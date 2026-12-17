// services/authApi.ts
import { UpdateProfilePayload } from '../types';

export const API_BASE_URL = 'https://voxa-backend-xg9i.onrender.com';

export interface StartAuthResponse {
	phone_number: string;
	channel: 'sms' | 'whatsapp';
	whatsapp_url?: string;
	whatsapp_code?: string;
	expires_in_seconds: number;
}

export interface VerifyAuthResponse {
	verified: boolean;
	auth_token?: string;
	display_name?: string | null;
	avatar_url?: string | null;
	low_bandwidth?: boolean;
	joined_circles?: string[];
}

export interface RestoreSessionResponse {
	authenticated: boolean;
	phone_number: string;
	display_name?: string | null;
	low_bandwidth?: boolean;
	joined_circles?: string[];
}

export async function requestVerification(
	phoneNumber: string,
	channel: 'sms' | 'whatsapp'
): Promise<StartAuthResponse> {
	const response = await fetch(`${API_BASE_URL}/auth/request-otp`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ phone_number: phoneNumber, channel }),
	});

	if (!response.ok) {
		const err = await response.json().catch(() => ({}));
		throw new Error(err.detail || `Server error (${response.status})`);
	}

	return response.json();
}

export async function verifySixDigitCode(
	phoneNumber: string,
	code: string
): Promise<VerifyAuthResponse> {
	const res = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			phone_number: phoneNumber.trim(),
			code: code.trim(),
		}),
	});

	if (!res.ok) {
		const err = await res.json().catch(() => ({}));
		throw new Error(err.detail || 'Invalid verification code');
	}

	return res.json();
}

export async function checkVerificationStatus(
	phoneNumber: string
): Promise<VerifyAuthResponse> {
	const cleanPhone = phoneNumber.trim().replace(/\s+/g, '');
	const res = await fetch(
		`${API_BASE_URL}/auth/status/${encodeURIComponent(cleanPhone)}`
	);
	if (!res.ok) {
		return { verified: false };
	}
	return res.json();
}

export async function restoreUserSession(
	phoneNumber: string,
	authToken: string
): Promise<RestoreSessionResponse | null> {
	const res = await fetch(`${API_BASE_URL}/auth/restore-session`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			phone_number: phoneNumber.trim().replace(/\s+/g, ''),
			auth_token: authToken.trim(),
		}),
	});

	if (res.status === 401) {
		throw new Error('UNAUTHORIZED');
	}

	if (!res.ok) {
		return null;
	}

	return res.json();
}

export async function updateUserProfile(
	payload: UpdateProfilePayload,
	authToken: string
) {
	const response = await fetch(`${API_BASE_URL}/users/profile`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${authToken}`,
		},
		body: JSON.stringify(payload),
	});
	if (!response.ok) {
		const err = await response.json().catch(() => ({}));
		throw new Error(err.detail || 'Failed to update profile');
	}
	return response.json();
}

export async function saveUserPushToken(
	phoneNumber: string,
	expoPushToken: string,
	authToken: string
): Promise<void> {
	await fetch(`${API_BASE_URL}/users/push-token`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${authToken}`,
		},
		body: JSON.stringify({
			phone_number: phoneNumber.trim().replace(/\s+/g, ''),
			expo_push_token: expoPushToken.trim(),
		}),
	}).catch(() => {});
}

export async function uploadUserAvatar(
	localUrl: string, authToken: string
): Promise<string> {
	if (!localUrl.startsWith("file://")) {
		return localUrl;
	}

	const formData = new FormData();
	const filename = localUrl.split('/').pop() || 'avatar.jpg';
	const match = /\.(\w+)$/.exec(filename);
	const mimeType = match ? `image/${match[1].toLowerCase()}` : 'image/jpeg';

	formData.append('file', {
		uri: localUrl,
		name: filename,
		type: mimeType,
	} as any);

	const response = await fetch(`${API_BASE_URL}/users/avatar`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${authToken}`,
		},
		body: formData,
	});
	if (!response.ok) {
		const err = await response.json().catch(() => ({}));
		throw new Error(err.detail || 'Failed to upload avatar');
	}

	const data = await response.json();
	return data.avatar_url;
}
