import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useCallback, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Linking,
	RefreshControl,
	ScrollView,
	Text,
	TextInput,
	TouchableOpacity,
	View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
	CachedPrayerRoom,
	completeUserProfile,
	getCachedRooms,
	getParsedCircles,
	getUserSession,
} from "../../db/sqlite";
import {API_BASE_URL, updateUserProfile} from "../../services/authApi";
import {fetchLiveRooms} from "../../constants/roomsApi";


const DEFAULT_DIRECTORY = [
	"Morning Prayer Circle",
	"Grace Cathedral",
	"Lagos Fellowship",
	"Vesper Hymns Community",
];

export default function CirclesScreen() {
	const [joinedCircles, setJoinedCircles] = useState<string[]>([]);
	const [liveRooms, setLiveRooms] = useState<CachedPrayerRoom[]>([]);
	const [searchQuery, setSearchQuery] = useState("");
	const [userName, setUserName] = useState("Member");
	const [syncing, setSyncing] = useState(false);
	const [refreshing, setRefreshing] = useState(false);

	const loadData = async () => {
		const session = getUserSession();
		if (session?.display_name) setUserName(session.display_name);
		setJoinedCircles(getParsedCircles());
		setLiveRooms(getCachedRooms());

		try {
			const remoteRooms = await fetchLiveRooms();
			setLiveRooms(remoteRooms);
		} catch {}
	};

	useFocusEffect(
		useCallback(() => {
			loadData();
		}, [])
	);

	const onRefresh = async () => {
		setRefreshing(true);
		await loadData();
		setRefreshing(false);
	};
	const syncCirclesEverywhere = async (updated: string[]) => {
		setJoinedCircles(updated);
		const session = getUserSession();
		if (!session) return;

		// 1. Save immediately in local SQLite
		completeUserProfile(
			session.display_name || "Member",
			session.avatar_uri ?? undefined,
			session.low_bandwidth === 1,
			updated
		);

		// 2. Sync to FastAPI database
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
						low_bandwidth: session.low_bandwidth === 1,
						joined_circles: updated,
					},
					token
				);
			}
		} catch {
			// Saved locally; will sync when online
		} finally {
			setSyncing(false);
		}
	};

	const handleToggleJoin = (circleName: string) => {
		const exists = joinedCircles.includes(circleName);
		const updated = exists
			? joinedCircles.filter((c) => c !== circleName)
			: [...joinedCircles, circleName];
		syncCirclesEverywhere(updated);
	};

	const handleCreateCircle = () => {
		const clean = searchQuery.trim();
		if (clean.length < 3) {
			Alert.alert(
				"Circle Name Too Short",
				"Enter at least 3 characters to create a new church or cell group."
			);
			return;
		}
		if (!joinedCircles.includes(clean)) {
			syncCirclesEverywhere([clean, ...joinedCircles]);
		}
		setSearchQuery("");
	};

	const handleInviteCircleWhatsApp = async (circleName: string) => {
		const slug = circleName
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/(^-|-$)/g, "");
		const link = `${API_BASE_URL}/join/${encodeURIComponent(slug)}`;
		const msg = encodeURIComponent(
			`🙏 ${userName} invited you to join *${circleName}* on Voxa.\n\nTap to join our low-data live prayer line:\n${link}`
		);

		try {
			await Linking.openURL(`whatsapp://send?text=${msg}`);
		} catch {
			Alert.alert("WhatsApp Not Found", "Could not open WhatsApp on this device.");
		}
	};

	const getActiveRoomForCircle = (circleName: string) =>
		liveRooms.find(
			(r) =>
				r.status === "live" &&
				r.circle.toLowerCase() === circleName.toLowerCase()
		);

	const trimmed = searchQuery.trim();
	const discoverCircles = Array.from(
		new Set([...DEFAULT_DIRECTORY, ...liveRooms.map((r) => r.circle)])
	).filter(
		(name) =>
			!joinedCircles.includes(name) &&
			name.toLowerCase().includes(trimmed.toLowerCase())
	);
	return (
		<SafeAreaView className="flex-1 bg-[#f8f9ff]" edges={["top"]}>
			{/* Top Midnight Navy Header */}
			<View className="h-16 px-5 bg-[#1A2436] flex-row items-center justify-between">
				<View>
					<View className="flex-row items-center gap-2">
						<Text className="text-[19px] font-bold text-white">
							Prayer Circles
						</Text>
						{syncing && <ActivityIndicator size="small" color="#f46b5b" />}
					</View>
					<Text className="text-[11px] font-semibold text-[#dce9ff] uppercase tracking-wider">
						{joinedCircles.length} Active Fellowships
					</Text>
				</View>

				<TouchableOpacity
					onPress={() => router.push("/(tabs)/home?openCreate=1")}
					activeOpacity={0.85}
					className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f46b5b]"
				>
					<Ionicons name="radio" size={15} color="#FFFFFF" />
					<Text className="text-[12px] font-bold text-white">Start Watch</Text>
				</TouchableOpacity>
			</View>

			<ScrollView
				refreshControl={
					<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
				}
				contentContainerStyle={{ padding: 20, paddingBottom: 110, gap: 16 }}
				showsVerticalScrollIndicator={false}
			>
				{/* Search or Create Circle Input */}
				<View className="flex-row items-center bg-white border border-[#dce9ff] rounded-2xl px-3.5 py-2.5">
					<Ionicons
						name="search"
						size={18}
						color="#555f73"
						style={{ marginRight: 8 }}
					/>
					<TextInput
						value={searchQuery}
						onChangeText={setSearchQuery}
						placeholder="Search or create a church / cell group..."
						placeholderTextColor="#555f73"
						className="flex-1 text-[14px] text-[#0b1c30]"
					/>
					{trimmed.length >= 3 && (
						<TouchableOpacity
							onPress={handleCreateCircle}
							className="px-3 py-1.5 rounded-full bg-[#f46b5b]"
						>
							<Text className="text-[11px] font-bold text-white">+ Create</Text>
						</TouchableOpacity>
					)}
				</View>

				{/* Joined Circles */}
				<View className="gap-3">
					<Text className="text-[16px] font-bold text-[#0b1c30]">
						Your Joined Fellowships
					</Text>

					{joinedCircles.length === 0 ? (
						<View className="p-5 rounded-2xl bg-white border border-[#dce9ff] items-center">
							<Ionicons name="people-outline" size={32} color="#555f73" />
							<Text className="text-[14px] font-bold text-[#0b1c30] mt-2">
								No circles joined yet
							</Text>
							<Text className="text-[12px] text-[#58413e] text-center mt-1">
								Join a fellowship below or create your own group above.
							</Text>
						</View>
					) : (
						joinedCircles.map((circle) => {
							const activeRoom = getActiveRoomForCircle(circle);
							return (
								<View
									key={circle}
									className="p-4 rounded-2xl bg-white border border-[#e5eeff]"
								>
									<View className="flex-row items-center justify-between">
										<View className="flex-row items-center gap-3 flex-1 pr-2">
											<View className="w-11 h-11 rounded-xl bg-[#eff4ff] items-center justify-center">
												<Ionicons
													name="people"
													size={21}
													color={activeRoom ? "#f46b5b" : "#0b1c30"}
												/>
											</View>
											<View className="flex-1">
												<Text className="text-[16px] font-bold text-[#0b1c30]">
													{circle}
												</Text>
												<Text className="text-[12px] text-[#58413e]">
													{activeRoom
														? `LIVE NOW • ${activeRoom.listeners} listening`
														: "Always-ready audio prayer line"}
												</Text>
											</View>
										</View>

										<TouchableOpacity
											onPress={() => handleToggleJoin(circle)}
											className="p-1.5"
										>
											<Ionicons
												name="checkmark-circle"
												size={22}
												color="#f46b5b"
											/>
										</TouchableOpacity>
									</View>

									<View className="mt-3 pt-3 border-t border-[#eff4ff] flex-row items-center gap-2">
										<TouchableOpacity
											onPress={() =>
												activeRoom
													? router.push({
														pathname: "/room/[id]",
														params: {
															id: activeRoom.id,
															title: activeRoom.title,
															host: activeRoom.host,
															circle: activeRoom.circle,
														},
													})
													: router.push("/(tabs)/home?openCreate=1")
											}
											activeOpacity={0.85}
											className={`flex-1 py-2.5 rounded-full flex-row items-center justify-center gap-1.5 ${
												activeRoom ? "bg-[#f46b5b]" : "bg-[#1A2436]"
											}`}
										>
											<Ionicons
												name={activeRoom ? "headset" : "mic"}
												size={14}
												color="#FFFFFF"
											/>
											<Text className="text-white text-[12px] font-bold">
												{activeRoom ? "Drop Into Live Room" : "Start Watch"}
											</Text>
										</TouchableOpacity>

										<TouchableOpacity
											onPress={() => handleInviteCircleWhatsApp(circle)}
											activeOpacity={0.85}
											className="px-4 py-2.5 rounded-full bg-[#128C7E] flex-row items-center gap-1.5"
										>
											<Ionicons name="logo-whatsapp" size={14} color="#FFFFFF" />
											<Text className="text-white text-[12px] font-bold">
												Invite
											</Text>
										</TouchableOpacity>
									</View>
								</View>
							);
						})
					)}
				</View>

				{/* Discover Sanctuaries */}
				{discoverCircles.length > 0 && (
					<View className="gap-3 pt-1">
						<Text className="text-[16px] font-bold text-[#0b1c30]">
							Discover Sanctuaries
						</Text>

						{discoverCircles.map((circleName) => (
							<View
								key={circleName}
								className="p-4 rounded-2xl bg-[#eff4ff] border border-[#dce9ff] flex-row items-center justify-between"
							>
								<View className="flex-1 pr-3">
									<Text className="text-[15px] font-bold text-[#0b1c30]">
										{circleName}
									</Text>
									<Text className="text-[12px] text-[#555f73] mt-0.5">
										Tap Join to follow live prayer watches
									</Text>
								</View>

								<TouchableOpacity
									onPress={() => handleToggleJoin(circleName)}
									activeOpacity={0.85}
									className="px-4 py-2 rounded-full bg-[#f46b5b]"
								>
									<Text className="text-white text-[12px] font-bold">
										+ Join
									</Text>
								</TouchableOpacity>
							</View>
						))}
					</View>
				)}
			</ScrollView>
		</SafeAreaView>
	);
}
