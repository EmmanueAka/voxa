// constants/roomsApi.ts
import { CachedPrayerRoom } from '../db/sqlite';
import { API_BASE_URL } from '../services/authApi';

export async function fetchLiveRooms(): Promise<CachedPrayerRoom[]> {
	const res = await fetch(`${API_BASE_URL}/rooms`);
	if (!res.ok) throw new Error('Failed to fetch rooms');
	return res.json();
}

export async function createServerRoom(payload: {
	title: string;
	host_name: string;
	host_phone: string;
	topic: string;
	circle: string;
	host_moderation: boolean;
	low_bandwidth: boolean;
}): Promise<CachedPrayerRoom> {
	const res = await fetch(`${API_BASE_URL}/rooms/create`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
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

export async function incrementRoomListener(roomId: string): Promise<void> {
	await fetch(`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}/join`, {
		method: 'POST',
	}).catch(() => {});
}

export async function fetchRoomStatus(
	roomId: string
): Promise<{ id: string; status: string; listeners: number }> {
	const res = await fetch(`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}`);
	if (!res.ok) return { id: roomId, status: 'ended', listeners: 0 };
	return res.json();
}

export async function endServerRoom(roomId: string): Promise<void> {
	const res = await fetch(
		`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}/end`,
		{
			method: 'POST',
		}
	);
	if (!res.ok) {
		throw new Error('Could not end prayer room on server');
	}
}
export async function fetchRoomAudioToken(
	roomId: string,
	identity: string,
	name: string,
	canPublish: boolean
): Promise<{ token: string; url: string }> {
	const res = await fetch(
		`${API_BASE_URL}/rooms/${encodeURIComponent(roomId)}/token`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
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
