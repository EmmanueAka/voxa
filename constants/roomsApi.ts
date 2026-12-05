// constants/roomsApi.ts
import * as SecureStore from 'expo-secure-store';
import { CachedPrayerRoom, getUserSession, LocalActivityItem } from '../db/sqlite';
import { API_BASE_URL } from '../services/authApi';

async function getStoredAuthToken(explicitToken?: string): Promise<string> {
	if (explicitToken && explicitToken.trim()) {
		return explicitToken.trim();
	}
	const secureToken = await SecureStore.getItemAsync('voxa_auth_token').catch(
		() => null
	);
	if (secureToken && secureToken.trim()) {
		return secureToken.trim();
	}
	const session = getUserSession();
	return session?.auth_token?.trim() || '';
}

async function authHeaders(
	explicitToken?: string
): Promise<Record<string, string>> {
	const token = await getStoredAuthToken(explicitToken);
	const headers: Record<string, string> = {
		'Content-Type': 'application/json',
	};
	if (token) {
		headers['Authorization'] = `Bearer ${token}`;
	}
	return headers;
}

export async function fetchLiveRooms(): Promise<CachedPrayerRoom[]> {
	const res = await fetch(`${API_BASE_URL}/rooms`);
	if (!res.ok) throw new Error('Failed to fetch rooms');
	return res.json();
}

export async function createServerRoom(
	payload: {
		title: string;
		host_name: string;
		host_phone: string;
		topic: string;
		circle: string;
		host_moderation: boolean;
		low_bandwidth: boolean;
		status?: 'live' | 'scheduled';
		schedule_label?: string;
	},
	authToken?: string
): Promise<CachedPrayerRoom> {
	const res = await fetch(`${API_BASE_URL}/rooms/create`, {
		method: 'POST',
		headers: await authHeaders(authToken),
		body: JSON.stringify(payload),
	});
	if (!res.ok) {
		const err = await res.json().catch(() => ({}));
		const msg =
			typeof err.detail === 'string'
				? err.detail
				: JSON.stringify(err.detail || `Server error (${res.status})`);
		throw new Error(msg);
	}
	return res.json();
}

export async function searchServerRooms(
	query: string
): Promise<CachedPrayerRoom[]> {
	const res = await fetch(
		`${API_BASE_URL}/rooms/search?q=${encodeURIComponent(query)}`
	);
	if (!res.ok) return [];
	return res.json();
}

export async function requestJoinRoom(
	roomId: string,
	requesterPhone: string,
	requesterName: string,
	authToken?: string
): Promise<void> {
	const res = await fetch(
		`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}/request-join`,
		{
			method: 'POST',
			headers: await authHeaders(authToken),
			body: JSON.stringify({
				requester_phone: requesterPhone,
				requester_name: requesterName,
			}),
		}
	);
	if (!res.ok) {
		const err = await res.json().catch(() => ({}));
		throw new Error(err.detail || 'Could not send join request');
	}
}

export async function startScheduledRoom(
	roomId: string,
	authToken?: string
): Promise<void> {
	const res = await fetch(
		`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}/go-live`,
		{
			method: 'POST',
			headers: await authHeaders(authToken),
		}
	);
	if (!res.ok) {
		const err = await res.json().catch(() => ({}));
		throw new Error(err.detail || 'Could not start scheduled prayer room');
	}
}

export async function incrementRoomListener(
	roomId: string,
	participantPhone?: string,
	participantName?: string
): Promise<void> {
	await fetch(`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}/join`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			participant_phone: participantPhone || null,
			participant_name: participantName || null,
		}),
	}).catch(() => {});
}

export async function fetchRoomStatus(
	roomId: string
): Promise<{ id: string; status: string; listeners: number }> {
	const res = await fetch(`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}`);
	if (!res.ok) return { id: roomId, status: 'ended', listeners: 0 };
	return res.json();
}

export async function endServerRoom(
	roomId: string,
	authToken?: string
): Promise<void> {
	const res = await fetch(
		`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}/end`,
		{
			method: 'POST',
			headers: await authHeaders(authToken),
		}
	);
	if (!res.ok) {
		const err = await res.json().catch(() => ({}));
		throw new Error(err.detail || 'Could not end prayer room on server');
	}
}

export async function fetchUserActivity(
	phoneNumber: string
): Promise<LocalActivityItem[]> {
	const cleanPhone = phoneNumber.trim();
	if (!cleanPhone) return [];

	const res = await fetch(
		`${API_BASE_URL}/activity/${encodeURIComponent(cleanPhone)}`
	);
	if (!res.ok) return [];

	const rows: Array<{
		id: number;
		room_id: string;
		room_title: string;
		circle: string;
		actor_phone: string;
		action: string;
		created_at: string;
	}> = await res.json();

	return rows.map((row) => ({
		id: `server-${row.id}`,
		phone_number: row.actor_phone,
		room_id: row.room_id,
		room_title: row.room_title,
		circle: row.circle || 'Morning Prayer Circle',
		action:
			row.action === 'created_room'
				? 'created'
				: row.action === 'ended_room'
					? 'ended'
					: 'joined',
		timestamp: row.created_at,
	}));
}

export async function fetchRoomHistory(
	phoneNumber?: string,
	circle?: string
): Promise<CachedPrayerRoom[]> {
	const params = new URLSearchParams();
	if (phoneNumber) params.set('phone', phoneNumber.trim());
	if (circle) params.set('circle', circle);

	const query = params.toString() ? `?${params.toString()}` : '';
	const res = await fetch(`${API_BASE_URL}/rooms/history${query}`);
	if (!res.ok) return [];
	return res.json();
}

export async function fetchRoomAudioToken(
	roomId: string,
	identity: string,
	name: string,
	canPublish: boolean,
	authToken?: string
): Promise<{ token: string; url: string }> {
	const res = await fetch(
		`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}/token`,
		{
			method: 'POST',
			headers: await authHeaders(authToken),
			body: JSON.stringify({
				participant_identity: identity,
				participant_name: name,
				can_publish: canPublish,
			}),
		}
	);

	if (!res.ok) {
		const err = await res.json().catch(() => ({}));
		throw new Error(err.detail || 'Could not fetch LiveKit audio token');
	}

	return res.json();
}

export async function grantStagePermission(
	roomId: string,
	participantIdentity: string,
	canPublish: boolean,
	authToken?: string
): Promise<void> {
	const res = await fetch(
		`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}/grant-stage`,
		{
			method: 'POST',
			headers: await authHeaders(authToken),
			body: JSON.stringify({
				participant_identity: participantIdentity,
				can_publish: canPublish,
			}),
		}
	);

	if (!res.ok) {
		const err = await res.json().catch(() => ({}));
		const msg =
			typeof err.detail === 'string'
				? err.detail
				: JSON.stringify(
					err.detail || 'Could not grant stage microphone permission'
				);
		throw new Error(msg);
	}
}
