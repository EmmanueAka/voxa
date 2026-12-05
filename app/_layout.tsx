import Constants from "expo-constants";
import * as Device from "expo-device";
import { useFonts } from "expo-font";
import * as Notifications from "expo-notifications";
import { router, SplashScreen, Stack, usePathname } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import {
  clearUserSession,
  completeUserProfile,
  getUserSession,
  initDatabase,
} from "../db/sqlite";
import { restoreUserSession, saveUserPushToken } from "../services/authApi";
import "./global.css";

if (Platform.OS !== "web") {
  const { registerGlobals } = require("@livekit/react-native");
  registerGlobals();
}

// Configure how notifications appear when the app is open in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function registerPushTokenWithServer(
    phoneNumber: string,
    authToken: string
) {
  if (!phoneNumber || !authToken || !Device.isDevice) return;

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("prayer-rooms", {
        name: "Prayer Rooms",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern:[0, 255, 255, 255],
        lightColor: "#f46b5b",
        sound: "default",
      });
    }

    const { status: existingStatus } =
        await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") return;

    const projectId =
        Constants?.expoConfig?.extra?.eas?.projectId ??
        Constants?.easConfig?.projectId;

    if (!projectId) {
      console.warn("[Push] Missing EAS projectId in app.json / app.config.js");
      return;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    await saveUserPushToken(phoneNumber, tokenData.data, authToken);
  } catch (err) {
    console.warn("[Push] Token registration skipped/failed:", err);
  }
}

SplashScreen.preventAutoHideAsync().catch(() => {});

initDatabase();

export default function RootLayout() {
  const [fontsLoaded, error] = useFonts({
    "jakarta-normal": require("../assets/font/PlusJakartaSans-VariableFont_wght.ttf"),
    "jakarta-italic": require("../assets/font/PlusJakartaSans-Italic-VariableFont_wght.ttf"),
  });
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    initDatabase();
    setDbReady(true);
  }, []);

  const pathname = usePathname();

  // Listen for notification taps while app is running or backgrounded
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(
        (response) => {
          const data = response.notification.request.content.data as {
            type?: string;
            roomId?: string;
          };

          if (
              data?.roomId &&
              (data.type === "ROOM_CREATED" || data.type === "JOIN_REQUEST")
          ) {
            router.push(`/join/${data.roomId}`);
          }
        }
    );

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!dbReady || (!fontsLoaded && !error)) return;

    const bootSession = async () => {
      // Hide native splash immediately so animated app/index.tsx is visible
      await SplashScreen.hideAsync().catch(() => {});

      const isDeepLink = pathname.startsWith("/join/");
      try {
        initDatabase();
        const session = getUserSession();

        // Brief pause so <Stack /> mounts and user sees animated Voxa splash
        await new Promise((resolve) => setTimeout(resolve, 650));

        if (!session) {
          if (!isDeepLink) router.replace("/(onboarding)/welcome");
          return;
        }

        if (session.is_verified === 0) {
          router.replace({
            pathname: "/(onboarding)/verification-code",
            params: {
              phone: session.phone_number,
              channel: session.verification_channel,
            },
          });
          return;
        }

        if (!session.display_name) {
          router.replace("/(onboarding)/profile-setup");
          return;
        }

        // Check if app was launched from a cold start via tapping a notification
        const lastNotification =
            await Notifications.getLastNotificationResponseAsync();
        const notifData = lastNotification?.notification.request.content
            .data as { type?: string; roomId?: string } | undefined;

        if (
            notifData?.roomId &&
            (notifData.type === "ROOM_CREATED" ||
                notifData.type === "JOIN_REQUEST")
        ) {
          router.replace(`/join/${notifData.roomId}`);
        } else if (!isDeepLink) {
          router.replace("/(tabs)/home");
        }

        // Silently verify token, sync latest profile, and register Expo Push Token
        const storedToken =
            (await SecureStore.getItemAsync("voxa_auth_token")) ||
            session.auth_token;

        if (!storedToken) {
          await clearUserSession();
          router.replace("/(onboarding)/send-verification");
          return;
        }

        registerPushTokenWithServer(session.phone_number, storedToken);

        try {
          const data = await restoreUserSession(
              session.phone_number,
              storedToken
          );

          if (data?.display_name) {
            completeUserProfile(
                data.display_name,
                undefined,
                data.low_bandwidth ?? true,
                data.joined_circles ?? []
            );
          }
        } catch (err: any) {
          if (err?.message === "UNAUTHORIZED") {
            await clearUserSession();
            await SecureStore.deleteItemAsync("voxa_auth_token").catch(
                () => {}
            );
            router.replace("/(onboarding)/send-verification");
          }
        }
      } catch (networkErr) {
        console.error("Boot session error:", networkErr);
      }
    };

    bootSession();
  }, [dbReady, fontsLoaded, error]);

  if (!dbReady) return null;

  return (
      <View className="flex-1 bg-[#effcf9]">
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }} />
      </View>
  );
}
