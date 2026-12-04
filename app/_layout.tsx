import { useFonts } from "expo-font";
import { router, SplashScreen, Stack } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import {Platform, View} from "react-native";
import { clearUserSession, getUserSession, initDatabase } from "../db/sqlite";
import { API_BASE_URL } from "../services/authApi";
import "./global.css";
import { usePathname } from "expo-router";
import { registerGlobals } from "@livekit/react-native";
import { StatusBar } from "expo-status-bar";


if(Platform.OS !== "web"){
  const { registerGlobals } = require('@livekit/react-native');
  registerGlobals();
}

SplashScreen.preventAutoHideAsync().catch(() => {});

initDatabase();

export default function RootLayout() {
  const [fontsLoaded, error] = useFonts({
    "jakarta-normal": require("../assets/font/PlusJakartaSans-VariableFont_wght.ttf"),
    "jakarta-italic": require("../assets/font/PlusJakartaSans-Italic-VariableFont_wght.ttf"),
  });
  const [isReady, setIsReady] = useState(false);
  const [dbReady, setDbReady] = useState(false)

  useEffect(() => {
    initDatabase();
    setDbReady(true)
  }, []);

  const pathname = usePathname();

  useEffect(() => {
    if (!dbReady || (!fontsLoaded && !error)) return;

    const bootSession = async () => {

      const isDeepLink = pathname.startsWith("/join/");
      try {
        initDatabase();
        const session = getUserSession();

        // Allow <Stack /> to mount before navigating
        await new Promise((resolve) => setTimeout(resolve, 50));

        if (!session) {
          if(!isDeepLink) router.replace("/(onboarding)/welcome");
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

        if(!isDeepLink){
        router.replace("/(tabs)/home");
        }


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
      } catch (networkErr) {
        console.error("Boot session error:", networkErr);
      } finally {
        setIsReady(true);
        await SplashScreen.hideAsync().catch(() => {});
      }
    };

    bootSession();
  }, [dbReady, fontsLoaded, error]);

  if(!dbReady) return null;

  return (
    <View className="flex-1 bg-[#effcf9]">
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}
