import { useFonts } from "expo-font";
import { router, SplashScreen, Stack } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { clearUserSession, getUserSession, initDatabase } from "../db/sqlite";
import { API_BASE_URL } from "../services/authApi";
import "./global.css";
import { registerGlobals } from "@livekit/react-native";


registerGlobals();

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, error] = useFonts({
    "jakarta-normal": require("../assets/font/PlusJakartaSans-VariableFont_wght.ttf"),
    "jakarta-italic": require("../assets/font/PlusJakartaSans-Italic-VariableFont_wght.ttf"),
  });
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!fontsLoaded && !error) return;

    const bootSession = async () => {
      try {
        initDatabase();
        const session = getUserSession();

        // Allow <Stack /> to mount before navigating
        await new Promise((resolve) => setTimeout(resolve, 50));

        if (!session) {
          router.replace("/(onboarding)/welcome");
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

        router.replace("/(tabs)/home");

        // Silently verify token with FastAPI in the background
        const storedToken =
          (await SecureStore.getItemAsync("voxa_auth_token")) ||
          session.auth_token;

        const res = await fetch(`${API_BASE_URL}/auth/restore-session`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone_number: session.phone_number,
            auth_token: storedToken,
          }),
        });

        if (res.status === 401) {
          await clearUserSession();
          router.replace("/(onboarding)/send-verification");
        }
      } catch (e) {
        console.error("Boot session error:", e);
        router.replace("/(onboarding)/send-verification");
      } finally {
        setIsReady(true);
        await SplashScreen.hideAsync().catch(() => {});
      }
    };

    bootSession();
  }, [fontsLoaded, error]);

  return (
    <View className="flex-1 bg-[#effcf9]">
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}
