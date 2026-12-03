// services/authApi.ts
import {UpdateProfilePayload} from "../types";

export const API_BASE_URL = 'https://voxa-backend-xg9i.onrender.com';

export interface StartAuthResponse {
	phone_number: string;
	channel: 'sms' | 'whatsapp';
	whatsapp_url?: string;
	whatsapp_code?: string;
	expires_in_seconds: number;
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
): Promise<{ verified: boolean; auth_token: string }> {
	const response = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ phone_number: phoneNumber, code }),
	});

	if (!response.ok) {
		const err = await response.json().catch(() => ({}));
		throw new Error(err.detail || 'Invalid or expired code');
	}

	return response.json();
}

export async function checkVerificationStatus(
	phoneNumber: string
): Promise<{ verified: boolean; auth_token?: string }> {
	const response = await fetch(
		`${API_BASE_URL}/auth/status/${encodeURIComponent(phoneNumber)}`
	);
	if (!response.ok) return { verified: false };
	return response.json();
}

export async function updateServerProfile(
	phoneNumber: string,
	displayName: string,
	authToken: string
) {
	const response = await fetch(`${API_BASE_URL}/users/profile`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${authToken}`,
		},
		body: JSON.stringify({
			phone_number: phoneNumber,
			display_name: displayName,
		}),
	});

	if (!response.ok) {
		const err = await response.json().catch(() => ({}));
		throw new Error(err.detail || 'Failed to update profile');
	}

	return response.json();
}

export async function updateUserProfile(
	payload: UpdateProfilePayload,
	authToken: string
){
	const response = await fetch(`${API_BASE_URL}/users/profile`, {
		method: 'POST',
		headers: {
			'Content-Type' : 'application/json',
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