import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { icons } from "../../constants";
import { getAudioCodecConfig } from "../../constants/audioConfig";
import {
  completeUserProfile,
  getParsedCircles,
  getUserSession,
} from "../../db/sqlite";
import {updateUserProfile, uploadUserAvatar} from "../../services/authApi";
import {registerAndSyncPushToken} from "../../services/notifications";

const DEFAULT_CIRCLES = [
  "Morning Prayer Circle",
  "Grace Cathedral",
  "Lagos Fellowship",
  "Vesper Hymns Community",
];

const ProfileSetup = () => {
  const [displayName, setDisplayName] = useState("");
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [circleSearch, setCircleSearch] = useState("");
  const [availableCircles, setAvailableCircles] =
      useState<string[]>(DEFAULT_CIRCLES);
  const [selectedCircles, setSelectedCircles] = useState<string[]>([
    "Morning Prayer Circle",
  ]);
  const [lowBandwidth, setLowBandwidth] = useState(true);
  const [loading, setLoading] = useState(false);

  const codecConfig = getAudioCodecConfig(lowBandwidth);

  useEffect(() => {
    const session = getUserSession();
    if (session) {
      if (session.display_name) setDisplayName(session.display_name);
      if (session.avatar_uri) setAvatarUri(session.avatar_uri);
      setLowBandwidth(session.low_bandwidth === 1);

      const savedCircles = getParsedCircles();
      if (savedCircles.length > 0) {
        setSelectedCircles(savedCircles);
        setAvailableCircles((prev) =>
            Array.from(new Set([...prev, ...savedCircles]))
        );
      }
    }
  }, []);

  const trimmedSearch = circleSearch.trim();
  const filteredCircles = availableCircles.filter((circle) =>
      circle.toLowerCase().includes(trimmedSearch.toLowerCase())
  );

  const exactMatchExists = availableCircles.some(
      (c) => c.toLowerCase() === trimmedSearch.toLowerCase()
  );

  const toggleCircle = (circle: string) => {
    setSelectedCircles((prev) =>
        prev.includes(circle)
            ? prev.filter((item) => item !== circle)
            : [...prev, circle]
    );
  };

  const handleAddCustomCircle = () => {
    if (trimmedSearch.length < 3) return;
    setAvailableCircles((prev) => [trimmedSearch, ...prev]);
    setSelectedCircles((prev) =>
        prev.includes(trimmedSearch) ? prev : [trimmedSearch, ...prev]
    );
    setCircleSearch("");
  };

  const handlePickAvatar = async () => {
    try {
      const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
            "Permission Needed",
            "Please allow photo library access to upload a profile picture."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect:[1, 1],
        quality: 0.75,
      });

      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        setAvatarUri(result.assets[0].uri);
      }
    } catch {
      Alert.alert("Upload Error", "Could not open image picker right now.");
    }
  };

  const handleCompleteProfile = async () => {
    const cleanName = displayName.trim();
    if (cleanName.length < 2) {
      Alert.alert(
          "Name Required",
          "Please enter your Sanctuary Voice Name (at least 2 characters)."
      );
      return;
    }

    setLoading(true);
    try {
      const session = getUserSession();
      const token =
          (await SecureStore.getItemAsync("voxa_auth_token")) ||
          session?.auth_token ||
          "";
      const phoneNumber = session?.phone_number || "";

      let finalAvatarUrl = avatarUri ?? undefined;

      if (phoneNumber && token) {
        if (avatarUri){
          finalAvatarUrl = await uploadUserAvatar(avatarUri, token)
        }
        await updateUserProfile(
            {
              phone_number: phoneNumber,
              display_name: cleanName,
              low_bandwidth: lowBandwidth,
              joined_circles: selectedCircles,
            },
            token
        );

        await registerAndSyncPushToken(phoneNumber, token);
      }

      completeUserProfile(
          cleanName,
          avatarUri ?? undefined,
          lowBandwidth,
          selectedCircles
      );

      router.replace("/(tabs)/home");
    } catch (error: any) {
      Alert.alert(
          "Profile Error",
          error?.message || "Unable to save your stage profile."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSafeBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(onboarding)/send-verification");
    }
  };
  return (
      <SafeAreaView className="flex-1 bg-[#effcf9]">
        {/* Fixed Top App Header */}
        <View className="h-16 px-5 flex-row items-center justify-between bg-[#effcf9]/90 border-b border-[#d8e5e2]/50">
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
                onPress={handleSafeBack}
                activeOpacity={0.75}
                className="w-10 h-10 -ml-1 rounded-full items-center justify-center bg-[#e3f1ed]"
            >
              <Ionicons name="arrow-back" size={20} color="#121e1c" />
            </TouchableOpacity>
            <Image
                source={icons.icon}
                className="w-7 h-7 rounded-md"
                resizeMode="contain"
            />
            <Text className="text-[18px] font-semibold text-[#1a2a36]">Voxa</Text>
          </View>

          <View className="flex-row items-center gap-2">
            <TouchableOpacity
                onPress={() =>
                    Alert.alert(
                        "Audio Terms",
                        "Sanctuary rooms prioritize respectful voice fellowship and low-data Opus audio streaming."
                    )
                }
                activeOpacity={0.75}
            >
              <Text className="text-[13px] font-semibold text-[#1a2a32]">
                Audio Terms
              </Text>
            </TouchableOpacity>
            <View className="w-8 h-8 rounded-full bg-[#1a2a36] items-center justify-center">
              <Ionicons name="person" size={16} color="#FFFFFF" />
            </View>
          </View>
        </View>

        <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "height" : "padding"}
            className="flex-1"
        >
          <ScrollView
              contentContainerStyle={{ flexGrow: 1, paddingBottom: 40 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              className="px-5 pt-4"
          >
            {/* Top Step Progress & Status */}
            <View className="gap-1.5 mb-5">
              <View className="flex-row items-center justify-between">
                <Text className="text-[11px] font-semibold text-[#1a2a36] uppercase tracking-wider">
                  Step 3 of 3
                </Text>
                <View className="flex-row items-center gap-1.5">
                  <View className="w-1.5 h-1.5 rounded-full bg-[#f46b5b]" />
                  <Text className="text-[12px] font-medium text-[#1a2a36]">
                    Final Alignment
                  </Text>
                </View>
              </View>
              <View className="w-full h-1.5 bg-[#d8e5e2] rounded-full overflow-hidden">
                <View className="h-full bg-[#1a2a36] rounded-full w-full" />
              </View>
            </View>

            {/* Header Text Block */}
            <View className="mb-5">
              <Text className="text-[28px] leading-[36px] font-medium text-[#1a2a36] tracking-tight mb-1">
                Set Up Your Stage Profile
              </Text>
              <Text className="text-[14px] leading-[22px] text-[#1a2a36]">
                How fellowship members and room listeners will recognize your
                voice in the sanctuary.
              </Text>
            </View>

            {/* Interactive Profile Photo Uploader */}
            <View className="items-center justify-center py-2 mb-5">
              <TouchableOpacity
                  onPress={handlePickAvatar}
                  activeOpacity={0.85}
                  className="relative items-center justify-center"
              >
                <View className="w-32 h-32 rounded-full bg-[#c8ead9]/50 items-center justify-center">
                  <View className="w-28 h-28 rounded-full overflow-hidden bg-[#d8e5e2] items-center justify-center shadow-md">
                    {avatarUri ? (
                        <Image
                            source={{ uri: avatarUri }}
                            className="w-full h-full"
                            resizeMode="cover"
                        />
                    ) : (
                        <View className="items-center justify-center">
                          <Ionicons
                              name="person-outline"
                              size={42}
                              color="#213f33"
                          />
                        </View>
                    )}
                  </View>
                </View>

                {/* Camera Upload Floating Badge */}
                <View className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-[#1a2a36] items-center justify-center shadow-md border-2 border-[#effcf9]">
                  <Ionicons name="camera" size={17} color="#FFFFFF" />
                </View>
              </TouchableOpacity>

              <View className="flex-row items-center gap-1.5 mt-2.5">
                <Ionicons name="pulse" size={16} color="#004328" />
                <Text className="text-[11px] font-medium text-[#1a2a36]">
                  Stage audio silhouette active
                </Text>
              </View>
            </View>

            {/* Sanctuary Voice Name Input */}
            <View className="mb-5">
              <View className="flex-row items-center justify-between mb-1.5">
                <Text className="text-[14px] font-semibold text-[#121e1c]">
                  Sanctuary Voice Name
                </Text>
                <Text className="text-[11px] font-medium text-[#1a2a36]">
                  Visible to all
                </Text>
              </View>

              <View className="flex-row items-center bg-[#e3f1ed] rounded-xl px-4 py-3 shadow-xs">
                <Ionicons
                    name="mic-outline"
                    size={20}
                    color="#404942"
                    style={{ marginRight: 8 }}
                />
                <TextInput
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder="Enter your name (e.g. Grace Adebayo)"
                    placeholderTextColor="#707971"
                    className="flex-1 text-[16px] text-[#121e1c]"
                />
                {displayName.length > 0 && (
                    <TouchableOpacity
                        onPress={() => setDisplayName("")}
                        className="p-1"
                    >
                      <Ionicons name="close-circle" size={18} color="#404942" />
                    </TouchableOpacity>
                )}
              </View>
            </View>
            {/* Fellowship & Church Circle Selector */}
            <View className="mb-5">
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-[14px] font-semibold text-[#121e1c]">
                  Fellowship &amp; Church Circles
                </Text>
                <Text className="text-[11px] font-medium text-[#1a2a36]">
                  {selectedCircles.length} selected
                </Text>
              </View>

              {/* Circle Search Bar */}
              <View className="flex-row items-center bg-[#e9f7f3] border border-[#d8e5e2] rounded-xl px-3.5 py-2.5 mb-2.5">
                <Ionicons
                    name="search"
                    size={17}
                    color="#404942"
                    style={{ marginRight: 8 }}
                />
                <TextInput
                    value={circleSearch}
                    onChangeText={setCircleSearch}
                    placeholder="Search or create cathedral, parish, or cell group..."
                    placeholderTextColor="#707971"
                    className="flex-1 text-[14px] text-[#121e1c]"
                />
              </View>

              {/* Interactive Chip Tags */}
              <View className="flex-row flex-wrap gap-2">
                {trimmedSearch.length >= 3 && !exactMatchExists && (
                    <TouchableOpacity
                        onPress={handleAddCustomCircle}
                        activeOpacity={0.8}
                        className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#004328]"
                    >
                      <Ionicons name="add-circle" size={15} color="#FFFFFF" />
                      <Text className="text-[12px] font-semibold text-white">
                        Create "{trimmedSearch}"
                      </Text>
                    </TouchableOpacity>
                )}

                {filteredCircles.map((circle) => {
                  const isSelected = selectedCircles.includes(circle);
                  return (
                      <TouchableOpacity
                          key={circle}
                          onPress={() => toggleCircle(circle)}
                          activeOpacity={0.8}
                          className={`flex-row items-center gap-1.5 px-3.5 py-2 rounded-full ${
                              isSelected ? "bg-[#f46b5b] shadow-xs" : "bg-[#ddebe8]"
                          }`}
                      >
                        <Ionicons
                            name={isSelected ? "checkmark" : "add"}
                            size={15}
                            color={isSelected ? "#775a00" : "#404942"}
                        />
                        <Text
                            className={`text-[12px] font-medium ${
                                isSelected ? "text-[#aa352a]" : "text-[#f46b5b]"
                            }`}
                        >
                          {circle}
                        </Text>
                      </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Low-Bandwidth Mode Module Card */}
            <View className="bg-[#e3f1ed] rounded-2xl p-4 mb-5 shadow-xs">
              <View className="flex-row items-center justify-between gap-2 mb-1.5">
                <View className="flex-row items-center gap-2.5 flex-1">
                  <View className="w-10 h-10 rounded-xl bg-[#c8ead9] items-center justify-center">
                    <Ionicons name="cellular-outline" size={21} color="#0d5c3a" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[16px] font-semibold text-[#121e1c]">
                      Low-Bandwidth Mode
                    </Text>
                    <Text className="text-[11px] font-semibold text-[#f46b5b]">
                      {codecConfig.label} ({codecConfig.estimatedUsage})
                    </Text>
                  </View>
                </View>

                {/* Custom Switch Toggle */}
                <TouchableOpacity
                    onPress={() => setLowBandwidth((prev) => !prev)}
                    activeOpacity={0.85}
                    className={`w-12 h-7 rounded-full p-0.5 justify-center ${
                        lowBandwidth ? "bg-[#0b1c30]" : "bg-[#d8e5e2]"
                    }`}
                >
                  <View
                      className={`w-6 h-6 rounded-full bg-white shadow-sm ${
                          lowBandwidth ? "self-end" : "self-start"
                      }`}
                  />
                </TouchableOpacity>
              </View>

              <Text className="text-[13px] leading-[19px] text-[#f46b5b] pl-12">
                {lowBandwidth
                    ? "Optimized for 2G/3G networks using DTX silence suppression—uses zero data while you listen quietly."
                    : "Higher 24 kHz sample rate for clearer background instrumental worship during prayer sessions."}
              </Text>
            </View>

            {/* Acoustic Wave Decorative Graphic Block */}
            <View className="w-full bg-[#e9f7f3] rounded-2xl p-4 mb-6 flex-row items-center justify-between">
              <View>
                <Text className="text-[10px] font-semibold text-[#aa352a] uppercase tracking-wider">
                  Acoustic Balance
                </Text>
                <Text className="text-[14px] font-semibold text-[#f46b5b]">
                  Microphone calibrated
                </Text>
              </View>

              <View className="flex-row items-center gap-1 h-6">
                <View className="w-1 bg-[#004328] rounded-full h-3" />
                <View className="w-1 bg-[#0d5c3a] rounded-full h-5" />
                <View className="w-1 bg-[#775a00] rounded-full h-6" />
                <View className="w-1 bg-[#0d5c3a] rounded-full h-4" />
                <View className="w-1 bg-[#004328] rounded-full h-2" />
                <View className="w-1 bg-[#0d5c3a] rounded-full h-4" />
                <View className="w-1 bg-[#775a00] rounded-full h-5" />
                <View className="w-1 bg-[#004328] rounded-full h-3" />
              </View>
            </View>

            {/* Primary Action CTA Button */}
            <View className="gap-2">
              <TouchableOpacity
                  onPress={handleCompleteProfile}
                  disabled={loading}
                  activeOpacity={0.9}
                  className="w-full h-14 bg-[#0b1c30] rounded-xl flex-row items-center justify-center gap-2 shadow-md"
              >
                {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                ) : (
                    <>
                      <Text className="text-white font-semibold text-[15px]">
                        Complete &amp; Enter Sanctuary
                      </Text>
                      <Ionicons name="arrow-forward" size={19} color="#FFFFFF" />
                    </>
                )}
              </TouchableOpacity>

              <Text className="text-[11px] font-medium text-[#0b1c30] text-center mt-1">
                You can fine-tune voice reverb &amp; circle privacy anytime in
                Settings
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
  );
};

export default ProfileSetup;
