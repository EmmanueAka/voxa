import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import {useCallback, useRef, useState} from "react";
import {
	ActivityIndicator,
	Alert,
	FlatList,
	Image,
	Modal,
	ScrollView,
	Text,
	TouchableOpacity,
	View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getAudioCodecConfig } from "../../constants/audioConfig";
import { fetchRoomHistory } from "../../constants/roomsApi";
import {
	CachedPrayerRoom,
	clearUserSession,
	getParsedCircles,
	getUserSession, markUserVerified,
	updateLowBandwidthSetting,
	UserSession,
} from "../../db/sqlite";
import { updateUserProfile, restoreUserSession } from "../../services/authApi";

export default function ProfileTabScreen() {
	const [session, setSession] = useState<UserSession | null>(null);
	const [circles, setCircles] = useState<string[]>([]);
	const [pastRooms, setPastRooms] = useState<CachedPrayerRoom[]>([]);
	const [loadingHistory, setLoadingHistory] = useState(false);
	const [historyModalVisible, setHistoryModalVisible] = useState(false);
	const [syncing, setSyncing] = useState(false);

	const hasSyncedRef = useRef(false);

	useFocusEffect(
		useCallback(() => {
			let active = true;

			const loadProfileAndHistory = async () => {
				const currentSession = getUserSession();
				if (active) {
					setSession(currentSession);
					setCircles(getParsedCircles());
				}

				if (!currentSession?.phone_number) return;

				// Only hit the backend if avatar_uri is missing locally OR once on initial app launch
				if (!currentSession.avatar_uri || !hasSyncedRef.current) {
					hasSyncedRef.current = true;
					const token =
						(await SecureStore.getItemAsync("voxa_auth_token")) ||
						currentSession.auth_token ||
						"";
					if (token) {
						restoreUserSession(currentSession.phone_number, token)
							.then((fresh) => {
								if (fresh && fresh.authenticated && active) {
									markUserVerified(token, {
										display_name: fresh.display_name,
										avatar_url: fresh.avatar_url,
										low_bandwidth: fresh.low_bandwidth,
										joined_circles: fresh.joined_circles,
									});
									setSession(getUserSession());
									setCircles(getParsedCircles());
								}
							})
							.catch(() => {});
					}
				}

				setLoadingHistory(true);
				fetchRoomHistory(currentSession.phone_number)
					.then((history) => {
						if (active) setPastRooms(history);
					})
					.catch(() => {})
					.finally(() => {
						if (active) setLoadingHistory(false);
					});
			};

			loadProfileAndHistory();
			return () => {
				active = false;
			};
		}, [])
	);


	const lowBw = session?.low_bandwidth === 1;
	const codec = getAudioCodecConfig(lowBw);

	const handleToggleBandwidth = async () => {
		if (!session) return;
		const nextValue = !lowBw;

		updateLowBandwidthSetting(nextValue);
		setSession(getUserSession());

		setSyncing(true);
		try {
			const token =
				(await SecureStore.getItemAsync("voxa_auth_token")) ||
				session.auth_token ||
				"";
			if (session.phone_number && token) {
				await updateUserProfile(
					{
						phone_number: session.phone_number,
						display_name: session.display_name || "Member",
						low_bandwidth: nextValue,
						joined_circles: circles,
					},
					token
				);
			}
		} catch {
			// Saved locally in SQLite; will sync next time online
		} finally {
			setSyncing(false);
		}
	};

	const handleSignOut = () => {
		Alert.alert(
			"Sign Out of Voxa",
			"This will clear your local session from this phone. You can sign back in anytime with your phone number.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Sign Out",
					style: "destructive",
					onPress: async () => {
						await clearUserSession();
						router.replace("/(onboarding)/welcome");
					},
				},
			]
		);
	};

	const formatHistoryDate = (isoDate?: string) => {
		if (!isoDate) return "";
		try {
			return new Date(isoDate).toLocaleDateString(undefined, {
				month: "short",
				day: "numeric",
				year: "numeric",
			});
		} catch {
			return "";
		}
	};
	return (
		<SafeAreaView className="flex-1 bg-[#f8f9ff]" edges={["top"]}>
			{/* Top Midnight Navy Header */}
			<View className="h-16 px-5 bg-[#1A2436] flex-row items-center justify-between">
				<View>
					<Text className="text-[19px] font-bold text-white">
						Stage Profile
					</Text>
					<Text className="text-[11px] font-semibold text-[#dce9ff] uppercase tracking-wider">
						Sanctuary Identity &amp; Audio
					</Text>
				</View>

				<TouchableOpacity
					onPress={() => router.push("/(onboarding)/profile-setup")}
					activeOpacity={0.85}
					className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f46b5b]"
				>
					<Ionicons name="pencil" size={14} color="#FFFFFF" />
					<Text className="text-[12px] font-bold text-white">Edit</Text>
				</TouchableOpacity>
			</View>

			<ScrollView
				contentContainerStyle={{ padding: 20, paddingBottom: 110, gap: 16 }}
				showsVerticalScrollIndicator={false}
			>
				{/* Stage Identity Card */}
				<View className="p-5 rounded-2xl bg-white border border-[#dce9ff] items-center shadow-xs">
					<View className="w-24 h-24 rounded-full bg-[#f46b5b]/15 items-center justify-center mb-3">
						<View className="w-20 h-20 rounded-full overflow-hidden bg-[#eff4ff] items-center justify-center">
							{session?.avatar_uri ? (
								<Image
									source={{ uri: session.avatar_uri }}
									className="w-full h-full"
									resizeMode="cover"
								/>
							) : (
								<Ionicons name="person" size={36} color="#1A2436" />
							)}
						</View>
					</View>

					<Text className="text-[20px] font-bold text-[#0b1c30]">
						{session?.display_name || "Sanctuary Member"}
					</Text>
					<Text className="text-[13px] font-medium text-[#555f73] mt-0.5">
						{session?.phone_number || "Verified Phone"}
					</Text>

					<View className="flex-row items-center gap-1.5 mt-3 px-3 py-1 rounded-full bg-[#e5eeff]">
						<Ionicons name="shield-checkmark" size={14} color="#f46b5b" />
						<Text className="text-[11px] font-semibold text-[#0b1c30]">
							Verified via {session?.verification_channel?.toUpperCase() || "SMS"}
						</Text>
					</View>
				</View>

				{/* Low-Bandwidth Opus Audio Engine Card */}
				<View className="p-4 rounded-2xl bg-[#eff4ff] border border-[#dce9ff]">
					<View className="flex-row items-center justify-between gap-2">
						<View className="flex-row items-center gap-3 flex-1">
							<View className="w-10 h-10 rounded-xl bg-[#f46b5b]/15 items-center justify-center">
								<Ionicons name="cellular" size={20} color="#f46b5b" />
							</View>
							<View className="flex-1">
								<View className="flex-row items-center gap-2">
									<Text className="text-[15px] font-bold text-[#0b1c30]">
										Low-Bandwidth Mode
									</Text>
									{syncing && <ActivityIndicator size="small" color="#f46b5b" />}
								</View>
								<Text className="text-[11px] font-semibold text-[#aa352a]">
									{codec.label} • {codec.estimatedUsage}
								</Text>
							</View>
						</View>

						<TouchableOpacity
							onPress={handleToggleBandwidth}
							activeOpacity={0.85}
							className={`w-12 h-7 rounded-full p-0.5 justify-center ${
								lowBw ? "bg-[#f46b5b]" : "bg-[#bdc7de]"
							}`}
						>
							<View
								className={`w-6 h-6 rounded-full bg-white shadow-sm ${
									lowBw ? "self-end" : "self-start"
								}`}
							/>
						</TouchableOpacity>
					</View>

					<Text className="text-[12px] leading-[18px] text-[#58413e] mt-2.5">
						{lowBw
							? "Active: Uses 16 kbps Opus voice compression with DTX silence suppression—ideal for 2G/3G prayer watches."
							: "Standard: Uses 32 kbps Opus audio for richer background worship music during live sessions."}
					</Text>
				</View>

				{/* Joined Fellowships Summary */}
				<View className="p-4 rounded-2xl bg-white border border-[#e5eeff]">
					<View className="flex-row items-center justify-between mb-2.5">
						<Text className="text-[14px] font-bold text-[#0b1c30]">
							My Fellowships ({circles.length})
						</Text>
						<TouchableOpacity onPress={() => router.push("/(tabs)/circles")}>
							<Text className="text-[12px] font-semibold text-[#aa352a]">
								Manage
							</Text>
						</TouchableOpacity>
					</View>

					<View className="flex-row flex-wrap gap-2">
						{circles.length === 0 ? (
							<Text className="text-[12px] text-[#58413e]">
								No fellowships selected yet.
							</Text>
						) : (
							circles.map((circle) => (
								<View
									key={circle}
									className="px-3 py-1.5 rounded-full bg-[#e5eeff]"
								>
									<Text className="text-[12px] font-semibold text-[#0b1c30]">
										{circle}
									</Text>
								</View>
							))
						)}
					</View>
				</View>

				{/* Past Prayer Watches History */}
				<View className="p-4 rounded-2xl bg-white border border-[#e5eeff]">
					<View className="flex-row items-center justify-between mb-2.5">
						<View className="flex-row items-center gap-2">
							<Text className="text-[14px] font-bold text-[#0b1c30]">
								Past Prayer Watches ({pastRooms.length})
							</Text>
							{loadingHistory && (
								<ActivityIndicator size="small" color="#f46b5b" />
							)}
						</View>

						{pastRooms.length > 5 && (
							<TouchableOpacity onPress={() => setHistoryModalVisible(true)}>
								<Text className="text-[12px] font-semibold text-[#aa352a]">
									View All
								</Text>
							</TouchableOpacity>
						)}
					</View>

					{!loadingHistory && pastRooms.length === 0 ? (
						<Text className="text-[12px] text-[#58413e]">
							Your completed prayer rooms will appear here once ended.
						</Text>
					) : (
						<View className="gap-2.5">
							{pastRooms.slice(0, 5).map((room) => (
								<View
									key={room.id}
									className="p-3 rounded-xl bg-[#f8f9ff] border border-[#dce9ff] flex-row items-center justify-between"
								>
									<View className="flex-1 pr-2">
										<Text
											className="text-[13px] font-bold text-[#0b1c30]"
											numberOfLines={1}
										>
											{room.title}
										</Text>
										<Text className="text-[11px] text-[#555f73] mt-0.5">
											{room.circle} • {room.listeners} listeners
										</Text>
									</View>
									<View className="px-2.5 py-1 rounded-full bg-[#e5eeff]">
										<Text className="text-[10px] font-bold text-[#0b1c30] uppercase">
											Ended
										</Text>
									</View>
								</View>
							))}
						</View>
					)}
				</View>

				{/* Account Actions */}
				<TouchableOpacity
					onPress={() => router.push("/(onboarding)/profile-setup")}
					activeOpacity={0.85}
					className="p-4 rounded-2xl bg-white border border-[#e5eeff] flex-row items-center justify-between"
				>
					<View className="flex-row items-center gap-3">
						<Ionicons name="person-circle-outline" size={22} color="#1A2436" />
						<Text className="text-[14px] font-semibold text-[#0b1c30]">
							Update Voice Name, Photo &amp; Circles
						</Text>
					</View>
					<Ionicons name="chevron-forward" size={18} color="#555f73" />
				</TouchableOpacity>

				<TouchableOpacity
					onPress={handleSignOut}
					activeOpacity={0.85}
					className="p-4 rounded-2xl bg-[#ffdad6] flex-row items-center justify-center gap-2 mt-1"
				>
					<Ionicons name="log-out-outline" size={19} color="#93000a" />
					<Text className="text-[14px] font-bold text-[#93000a]">
						Sign Out
					</Text>
				</TouchableOpacity>
			</ScrollView>

			{/* Full History Modal */}
			<Modal
				visible={historyModalVisible}
				animationType="slide"
				presentationStyle="pageSheet"
				onRequestClose={() => setHistoryModalVisible(false)}
			>
				<SafeAreaView className="flex-1 bg-[#f8f9ff]" edges={["top", "bottom"]}>
					<View className="h-16 px-5 bg-[#1A2436] flex-row items-center justify-between">
						<View>
							<Text className="text-[18px] font-bold text-white">
								All Past Prayer Watches
							</Text>
							<Text className="text-[11px] font-semibold text-[#dce9ff] uppercase tracking-wider">
								{pastRooms.length} Completed Sessions
							</Text>
						</View>
						<TouchableOpacity
							onPress={() => setHistoryModalVisible(false)}
							className="w-9 h-9 rounded-full bg-white/15 items-center justify-center"
						>
							<Ionicons name="close" size={20} color="#FFFFFF" />
						</TouchableOpacity>
					</View>

					<FlatList
						data={pastRooms}
						keyExtractor={(item) => item.id}
						contentContainerStyle={{ padding: 20, gap: 12 }}
						renderItem={({ item }) => (
							<View className="p-4 rounded-2xl bg-white border border-[#dce9ff] flex-row items-center justify-between">
								<View className="flex-1 pr-3">
									<Text className="text-[15px] font-bold text-[#0b1c30]">
										{item.title}
									</Text>
									<Text className="text-[12px] text-[#58413e] mt-0.5">
										{item.circle} • Host: {item.host}
									</Text>
									<Text className="text-[11px] text-[#555f73] mt-1">
										{item.listeners} listeners
										{item.createdAt
											? ` • ${formatHistoryDate(item.createdAt)}`
											: ""}
									</Text>
								</View>
								<View className="px-3 py-1 rounded-full bg-[#e5eeff]">
									<Text className="text-[10px] font-bold text-[#0b1c30] uppercase">
										Ended
									</Text>
								</View>
							</View>
						)}
					/>
				</SafeAreaView>
			</Modal>
		</SafeAreaView>
	);
}
