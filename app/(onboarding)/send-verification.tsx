import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import {
    Alert,
    Image,
    KeyboardAvoidingView,
    Linking,
    Platform,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import CustomButtons from "../../components/CustomButtons";
import FormField from "../../components/FormField";
import { icons } from "../../constants";
import { savePendingPhone } from "../../db/sqlite";
import { requestVerification } from "../../services/authApi";

const SendVerification = () => {
  const [countryCode, setCountryCode] = useState("+234");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [debugStatus, setDebugStatus] = useState<string>("");

  // Strip spaces and leading zeros for clean E.164 format (+2348012345678)
  const cleanedDigits = phone.replace(/\D/g, "").replace(/^0+/, "");
  const fullPhoneNumber = `${countryCode}${cleanedDigits}`;

  const handleSendVerification = async (
    channel: "sms" | "whatsapp" = "sms",
  ) => {
    if (cleanedDigits.length < 7) {
      Alert.alert(
        "Invalid Number",
        "Please enter a valid mobile number without the country code.",
      );
      return;
    }

    setLoading(true);
    try {
      // 1. Request OTP / WhatsApp session from FastAPI
      const result = await requestVerification(fullPhoneNumber, channel);

      // 2. Save phone & chosen channel locally in SQLite
      savePendingPhone(fullPhoneNumber, channel);

      // 3. Open WhatsApp using the exact URL returned by FastAPI
      if (channel === "whatsapp" && result.whatsapp_url) {
        try {
          await Linking.openURL(result.whatsapp_url);
        } catch (err) {
          Alert.alert(
            "WhatsApp Not Found",
            "Could not open WhatsApp on this device. Please use SMS verification",
          );
          console.error("Error Connecting to whatsapp", err);
        }
      }

      // 4. Navigate to Step 2
      router.push({
        pathname: "/(onboarding)/verification-code",
        params: {
          phone: fullPhoneNumber,
          channel,
          whatsappCode: result.whatsapp_code ?? "",
          whatsappUrl: result.whatsapp_url ?? "",
        },
      });
    } catch (error: any) {
      Alert.alert(
        "Verification Error",
        error?.message ||
          "Unable to connect to Voxa servers. Please check your tunnel URL.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-[#effcf9]">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 36 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          className="px-5"
        >
          {/* Top Navigation & Progress */}
          <View className="flex-row items-center justify-between py-2 mb-4">
            <TouchableOpacity
              onPress={() => router.replace("/(onboarding)/welcome")}
              activeOpacity={0.75}
              className="w-10 h-10 rounded-full bg-[#e3f1ed] items-center justify-center"
            >
              <Ionicons name="chevron-back" size={16} />
            </TouchableOpacity>

            <View className="items-center gap-1.5">
              <Text className="text-[11px] font-semibold text-[#404942] tracking-wider uppercase">
                Step 1 of 3
              </Text>
              <View className="w-24 h-1.5 bg-[#d8e5e2] rounded-full overflow-hidden">
                <View className="w-1/3 h-full bg-[#004328] rounded-full" />
              </View>
            </View>

            <TouchableOpacity
              onPress={() =>
                Alert.alert(
                  "Phone Verification",
                  "Enter your mobile number without the country code. We will send a 6-digit confirmation code.",
                )
              }
              activeOpacity={0.75}
              className="w-10 h-10 rounded-full bg-[#e3f1ed] items-center justify-center"
            >
              <Ionicons name="star-half" size={16} />
            </TouchableOpacity>
          </View>

          {/* Sanctuary Waveform Brand Mark */}
          <View className="items-center justify-center my-2">
            <View className="w-16 h-16 rounded-full bg-[#e3f1ed] items-center justify-center p-3 shadow-sm">
              <Image
                source={icons.icon}
                className="w-full h-full rounded-full"
                resizeMode="contain"
              />
            </View>
          </View>

          {/* Header Text */}
          <View className="items-center mt-2 mb-6 px-2">
            <Text className="text-[28px] leading-[36px] font-medium text-[#121e1c] text-center tracking-tight mb-2">
              What's your phone number?
            </Text>
            <Text className="text-[14px] leading-[22px] text-[#404942] text-center max-w-[320px]">
              We'll send a 6-digit confirmation code via SMS. No passwords or
              email clutter needed.
            </Text>
          </View>

          {/* Phone Input Card using FormField */}
          <View className="bg-[#e3f1ed] rounded-2xl p-4 mb-5">
            <FormField
              title="Mobile Number"
              placeholder={
                countryCode === "+1" ? "(555) 000-0000" : "801 234 5678"
              }
              value={phone}
              handleChangeText={setPhone}
              isPhone={true}
              countryCode={countryCode}
              onCountryCodeChange={setCountryCode}
            />

            {/* Privacy Note */}
            <View className="flex-row items-start gap-2 mt-3.5 px-1">
              <Text className="flex-1 text-[12px] leading-[18px] text-[#404942]">
                Your phone number is private and never shared publicly.
              </Text>
            </View>
          </View>

          {/* Primary Action & WhatsApp Fast Access */}
          <View className="w-full gap-4">
            <CustomButtons
              title="Send Verification Code"
              onPress={() => handleSendVerification("sms")}
              isLoading={loading}
            />

            {/* Visual Separator */}
            <View className="flex-row items-center gap-3 my-1">
              <View className="flex-1 h-[1px] bg-[#d8e5e2]" />
              <Text className="text-[11px] font-semibold text-[#404942] lowercase tracking-wider">
                or continue with
              </Text>
              <View className="flex-1 h-[1px] bg-[#d8e5e2]" />
            </View>

            {/* WhatsApp Fast Access */}
            <TouchableOpacity
              onPress={() => handleSendVerification("whatsapp")}
              disabled={loading}
              activeOpacity={0.85}
              className="w-full py-3.5 px-4 bg-[#06c644] border border-[#d8e5e2] rounded-full flex-row items-center justify-center gap-2.5"
            >
              <Ionicons name="logo-whatsapp" size={24} color="#ffffff" />
              <Text className="text-[14px] font-semibold text-[#fff]">
                Continue with WhatsApp
              </Text>
              <View className="bg-[#c8ead9] px-2 py-0.5 rounded-full ml-1">
                <Text className="text-[10px] font-bold text-[#fff] uppercase tracking-wider">
                  Fast
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Footer Reassurance & Legal Note */}
          <View className="mt-8 px-2">
            <Text className="text-[12px] leading-[18px] text-[#404942] text-center">
              By continuing, you agree to the{" "}
              <Text className="text-[#004328] underline font-semibold">
                Voxa Community Guidelines
              </Text>{" "}
              and{" "}
              <Text className="text-[#004328] underline font-semibold">
                Terms of Sanctuary
              </Text>
              .
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default SendVerification;
