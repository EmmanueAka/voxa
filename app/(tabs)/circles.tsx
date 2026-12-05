import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";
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
	fetchLiveRooms,
	requestJoinRoom,
	searchServerRooms,
} from "../../constants/roomsApi";
import {
	CachedPrayerRoom,
	completeUserProfile,
	getCachedRooms,
	getParsedCircles,
	getUserSession,
} from "../../db/sqlite";
import { API_BASE_URL, updateUserProfile } from "../../services/authApi";

const DEFAULT_DIRECTORY = [
	"Morning Prayer Circle",
	"Grace Cathedral",
	"Lagos Fellowship",
	"Vesper Hymns Community",
];

export default function CirclesScreen() {
	const [joinedCircles, setJoinedCircles] = useState<string[]>([]);
	const [liveRooms, setLiveRooms] = useState<CachedPrayerRoom[]>([]);
	const [searchedRooms, setSearchedRooms] = useState<CachedPrayerRoom[]>([]);
	const [searchingRooms, setSearchingRooms] = useState(false);
	const [appliedRoomIds, setAppliedRoomIds] = useState<string[]>([]);
	const [searchQuery, setSearchQuery] = useState("");
	const [userName, setUserName] = useState("Member");
	const [userPhone, setUserPhone] = useState("");
	const [syncing, setSyncing] = useState(false);
	const [refreshing, setRefreshing] = useState(false);

	const loadData = async () => {
		const session = getUserSession();
		if (session?.display_name) setUserName(session.display_name);
		if (session?.phone_number) setUserPhone(session.phone_number);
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

	// Debounced database search for rooms whenever searchQuery changes
	useEffect(() => {
		const trimmed = searchQuery.trim();
		if (!trimmed) {
			setSearchedRooms([]);
			setSearchingRooms(false);
			return;
		}

		setSearchingRooms(true);
		const timer = setTimeout(async () => {
			try {
				const results = await searchServerRooms(trimmed);
				setSearchedRooms(results);
			} finally {
				setSearchingRooms(false);
			}
		}, 300);

		return () => clearTimeout(timer);
	}, [searchQuery]);

	const onRefresh = async () => {
		setRefreshing(true);
		await loadData();
		setRefreshing(false);
	};

	const syncCirclesEverywhere = async (updated: string[]) => {
		setJoinedCircles(updated);
		const session = getUserSession();
		if (!session) return;

		completeUserProfile(
			session.display_name || "Member",
			session.avatar_uri ?? undefined,
			session.low_bandwidth === 1,
			updated
		);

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

	const handleApplyToJoinRoom = async (room: CachedPrayerRoom) => {
		try {
			const session = getUserSession();
			const authToken =
				(await SecureStore.getItemAsync("voxa_auth_token")) ||
				session?.auth_token ||
				"";

			if (!authToken) {
				throw new Error("Session expired. Please sign in again.");
			}

			await requestJoinRoom(room.id, userPhone, userName, authToken);
			setAppliedRoomIds((prev) => Array.from(new Set([...prev, room.id])));

			if (room.status === "live") {
				router.push({
					pathname: "/room/[id]",
					params: {
						id: room.id,
						title: room.title,
						host: room.host,
						circle: room.circle,
						hostPhone: room.hostPhone || "",
						isHost: room.hostPhone === userPhone ? "1" : "0",
					},
				});
			}
		} catch (err: any) {
			console.error("Join request error:", err);
			// Optional: show toast or alert with err.message
		}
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
			Alert.alert(
				"WhatsApp Not Found",
				"Could not open WhatsApp on this device."
			);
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
							Search &amp; Circles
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
				{/* Search Rooms or Create Circle Input */}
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
						placeholder="Search live rooms, hosts, or circles..."
						placeholderTextColor="#555f73"
						className="flex-1 text-[14px] text-[#0b1c30]"
					/>
					{trimmed.length > 0 && (
						<TouchableOpacity
							onPress={() => setSearchQuery("")}
							className="mr-2"
						>
							<Ionicons name="close-circle" size={18} color="#94a3b8" />
						</TouchableOpacity>
					)}
					{trimmed.length >= 3 && (
						<TouchableOpacity
							onPress={handleCreateCircle}
							className="px-3 py-1.5 rounded-full bg-[#f46b5b]"
						>
							<Text className="text-[11px] font-bold text-white">+ Circle</Text>
						</TouchableOpacity>
					)}
				</View>

				{/* Live & Scheduled Rooms Search Results from Database */}
				{trimmed.length > 0 && (
					<View className="gap-3">
						<View className="flex-row items-center justify-between">
							<Text className="text-[16px] font-bold text-[#0b1c30]">
								Matching Prayer Rooms
							</Text>
							{searchingRooms && (
								<ActivityIndicator size="small" color="#f46b5b" />
							)}
						</View>

						{!searchingRooms && searchedRooms.length === 0 ? (
							<View className="p-4 rounded-2xl bg-white border border-[#dce9ff]">
								<Text className="text-[13px] text-[#555f73]">
									No rooms found matching "{trimmed}".
								</Text>
							</View>
						) : (
							searchedRooms.map((room) => {
								const isApplied = appliedRoomIds.includes(room.id);
								const isLive = room.status === "live";

								return (
									<View
										key={room.id}
										className="p-4 rounded-2xl bg-white border border-[#dce9ff]"
									>
										<View className="flex-row items-center justify-between mb-1.5">
											<View className="flex-row items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#eff4ff]">
												<View
													className={`w-2 h-2 rounded-full ${
														isLive ? "bg-[#f46b5b]" : "bg-[#0b1c30]"
													}`}
												/>
												<Text className="text-[10px] font-bold text-[#0b1c30] uppercase">
													{isLive
														? `LIVE • ${room.listeners} LISTENING`
														: room.scheduleLabel || "SCHEDULED"}
												</Text>
											</View>
											<Text className="text-[11px] text-[#555f73]">
												{room.circle}
											</Text>
										</View>

										<Text className="text-[16px] font-bold text-[#0b1c30]">
											{room.title}
										</Text>
										<Text className="text-[12px] text-[#58413e] mt-0.5">
											Host: {room.host}
										</Text>

										<TouchableOpacity
											onPress={() => handleApplyToJoinRoom(room)}
											activeOpacity={0.85}
											className={`mt-3 py-2.5 rounded-full flex-row items-center justify-center gap-1.5 ${
												isApplied ? "bg-[#128C7E]" : "bg-[#f46b5b]"
											}`}
										>
											<Ionicons
												name={
													isApplied
														? "checkmark-circle"
														: isLive
															? "headset"
															: "hand-right"
												}
												size={15}
												color="#FFFFFF"
											/>
											<Text className="text-white text-[12px] font-bold">
												{isApplied
													? "Request Sent • Enter Room"
													: isLive
														? "Apply & Drop In"
														: "Apply to Join Watch"}
											</Text>
										</TouchableOpacity>
									</View>
								);
							})
						)}
					</View>
				)}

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
