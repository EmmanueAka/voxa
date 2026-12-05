// services/notifications.ts
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { saveUserPushToken } from './authApi';

// Configure foreground notification behavior
Notifications.setNotificationHandler({
	handleNotification: async () => ({
		shouldShowAlert: true,
		shouldPlaySound: true,
		shouldSetBadge: false,
		shouldShowBanner: true,
		shouldShowList: true,
	}),
});

export async function registerAndSyncPushToken(
	phoneNumber: string,
	authToken: string
): Promise<string | null> {
	if (!phoneNumber || !authToken) return null;

	// Push notifications require a physical device
	if (!Device.isDevice) {
		console.log('[Push] Skipping push registration on simulator/emulator');
		return null;
	}

	// 1. Set up Android channel matching backend `channelId: "prayer-rooms"`
	if (Platform.OS === 'android') {
		await Notifications.setNotificationChannelAsync('prayer-rooms', {
			name: 'Prayer Rooms',
			importance: Notifications.AndroidImportance.MAX,
			vibrationPattern:[0, 250, 250, 250],
			lightColor: '#f46b5b',
			sound: 'default',
		});
	}

	// 2. Request permissions
	const { status: existingStatus } = await Notifications.getPermissionsAsync();
	let finalStatus = existingStatus;

	if (existingStatus !== 'granted') {
		const { status } = await Notifications.requestPermissionsAsync();
		finalStatus = status;
	}

	if (finalStatus !== 'granted') {
		console.log('[Push] Permission not granted');
		return null;
	}

	// 3. Get Expo Push Token using EAS Project ID
	const projectId =
		Constants?.expoConfig?.extra?.eas?.projectId ??
		Constants?.easConfig?.projectId;

	if (!projectId) {
		console.warn('[Push] Missing EAS projectId in app.json / app.config.js');
		return null;
	}

	try {
		const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
		const expoPushToken = tokenData.data;

		// 4. Sync token to FastAPI backend
		await saveUserPushToken(phoneNumber, expoPushToken, authToken);
		return expoPushToken;
	} catch (error) {
		console.error('[Push] Failed to get or save push token:', error);
		return null;
	}
}
