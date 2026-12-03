import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
	ActivityIndicator,
	Alert, AppState,
	Image, KeyboardAvoidingView,
	Linking,
	Modal, Platform,
	RefreshControl,
	ScrollView,
	Share,
	Text,
	TextInput,
	TouchableOpacity,
	View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { icons } from "../../constants";
import {
	createServerRoom,
	fetchLiveRooms, fetchUserActivity,
	incrementRoomListener,
} from "../../constants/roomsApi";
import {
	CachedPrayerRoom,
	getCachedRooms, getLocalActivity,
	getParsedCircles,
	getUserSession, LocalActivityItem, logLocalActivity,
	saveCachedRooms,
} from "../../db/sqlite";
import {API_BASE_URL} from "../../services/authApi";

const ACOUSTIC_TAGS = [
	"Open Fellowship",
	"Prayer & Devotion",
	"Low Bandwidth Audio",
];

export default function HomeRoomsScreen() {
	const { openCreate } = useLocalSearchParams<{ openCreate?: string }>();
	const openCreateValue = Array.isArray(openCreate)
		? openCreate[0]
		: openCreate;
	const [rooms, setRooms] = useState<CachedPrayerRoom[]>([]);
	const [refreshing, setRefreshing] = useState(false);
	const [creatingRoom, setCreatingRoom] = useState(false);
	const [activeFilter, setActiveFilter] = useState<
		"all" | "live" | "circles" | "scheduled" | "history"
	>("all");
	const [myCircles, setMyCircles] = useState<string[]>([]);
	const [userName, setUserName] = useState("Member");
	const [userPhone, setUserPhone] = useState("");
	const [activityHistory, setActivityHistory] = useState<LocalActivityItem[]>([])

	// 2-Step Create Room Modal State
	const [createVisible, setCreateVisible] = useState(false);
	const [newRoomName, setNewRoomName] = useState("Morning Mercy Prayers");
	const [selectedTag, setSelectedTag] = useState("Prayer & Devotion");
	const [hostModeration, setHostModeration] = useState(true);
	const [lowDataOpt, setLowDataOpt] = useState(true);
	const [createdRoom, setCreatedRoom] = useState<CachedPrayerRoom | null>(null);
	const [rsvpIds, setRsvpIds] = useState<string[]>([]);

	const syncRoomsFromDb = async (activePhone = userPhone) => {
		const local = getCachedRooms();
		if (local.length > 0) setRooms(local);

		try {
			const remote = await fetchLiveRooms();
			setRooms(remote);
			saveCachedRooms(remote);

			if (activePhone) {
				const cloudHistory = await fetchUserActivity(activePhone);
				for (const item of cloudHistory) {
					logLocalActivity(item);
				}
				setActivityHistory(getLocalActivity(activePhone));
			}
		} catch (err) {
			console.log("Error: Connecting to room", err);
		}
	};

	useFocusEffect(
		useCallback(() => {
			const session = getUserSession();
			if (session?.display_name) setUserName(session.display_name);
			if (session?.phone_number) setUserPhone(session.phone_number);
			if (session) setLowDataOpt(session.low_bandwidth === 1);

			const activePhone = session?.phone_number || "";
			setMyCircles(getParsedCircles());
			syncRoomsFromDb(activePhone);
			setActivityHistory(getLocalActivity(activePhone));

			const sub = AppState.addEventListener("change", (state) => {
				if(state === "active"){
					syncRoomsFromDb();
				}
			})

			return () => sub.remove()
		}, [])
	);


	useEffect(() => {
		if (openCreateValue === "1") {
			setCreatedRoom(null);
			setCreateVisible(true);
			router.setParams({ openCreate: "" });
		}
	}, [openCreateValue]);

	const onRefresh = async () => {
		setRefreshing(true);
		await syncRoomsFromDb();
		setRefreshing(false);
	};
	const activeShareLink = createdRoom
		? `${API_BASE_URL}/join/${encodeURIComponent(createdRoom.id)}`
		: "";

	const handleOpenCreateModal = () => {
		setCreatedRoom(null);
		setCreateVisible(true);
	};

	const handleCloseCreateModal = () => {
		setCreateVisible(false);
		setCreatedRoom(null);
	};

	const handleCreateRoomStep = async () => {
		const cleanTitle = newRoomName.trim();
		if (cleanTitle.length < 3) {
			Alert.alert(
				"Room Name Required",
				"Please enter a name for your prayer room."
			);
			return;
		}

		const firstCircle =
			myCircles.length > 0 ? myCircles[0] : "Morning Prayer Circle";

		setCreatingRoom(true);
		try {
			const created = await createServerRoom({
				title: cleanTitle,
				host_name: userName,
				host_phone: userPhone,
				topic: selectedTag,
				circle: firstCircle,
				host_moderation: hostModeration,
				low_bandwidth: lowDataOpt,
			});

			const updatedList = [
				created,
				...rooms.map((r) => ({ ...r, featured: false })),
			];
			setRooms(updatedList);
			saveCachedRooms(updatedList);
			setCreatedRoom(created);

			logLocalActivity({
				id: `created-${created.id}-${Date.now()}`,
				phone_number: userPhone,
				room_id: created.id,
				room_title: created.title,
				circle: created.circle,
				action: "created",
				timestamp: new Date().toISOString(),
			})
			setActivityHistory(getLocalActivity(userPhone));
		} catch (err: any) {
			Alert.alert(
				"Could Not Create Room",
				err?.message || "Check your backend server connection."
			);
		} finally {
			setCreatingRoom(false);
		}
	};

	const handleShareWhatsApp = async () => {
		if (!createdRoom) return;
		const msg = encodeURIComponent(
			`🙏 Join our live prayer watch: *${createdRoom.title}*\nLed by ${userName}\n\nTap to join the audio room (Low-Data mode ready):\n${activeShareLink}`
		);
		try {
			await Linking.openURL(`whatsapp://send?text=${msg}`);
		} catch(err) {
			Alert.alert(
				"WhatsApp Not Installed",
				"Could not open WhatsApp on this device. Use Copy Room Link instead."
			);
			console.log("Error sharing whatsApp Link", err);
		}
	};

	const handleShareSystemLink = async () => {
		if (!createdRoom) return;
		await Share.share({
			message: `Join our live prayer room "${createdRoom.title}" on Voxa: ${activeShareLink}`,
			url: activeShareLink,
		});
	};

	const handleEnterCreatedStage = () => {
		if (!createdRoom) return;
		const target = createdRoom;
		handleCloseCreateModal();

		router.push({
			pathname: "/room/[id]",
			params: {
				id: target.id,
				title: target.title,
				host: userName,
				circle: target.circle,
				isHost: "1",
			},
		});
	};

	const isRoomHost = (room: CachedPrayerRoom) => {
		const cleanUserPhone = userPhone.trim();
		const cleanHostPhone = (room.hostPhone || "").trim();

		if(cleanUserPhone && cleanHostPhone) {
			return cleanUserPhone === cleanHostPhone
		}
		return Boolean(userName) && room.host.trim() === userName.trim();
	};

	const handleEnterRoom = async (room: CachedPrayerRoom) => {
		const amIHost = isRoomHost(room);

		if (!amIHost) {
			void incrementRoomListener(room.id, userPhone, userName);
		}

		logLocalActivity({
			id: `joined-${room.id}-${Date.now()}`,
			phone_number: userPhone,
			room_id: room.id,
			room_title: room.title,
			circle: room.circle,
			action: amIHost ? "created" : "joined",
			timestamp: new Date().toISOString(),
		});
		setActivityHistory(getLocalActivity(userPhone));

		router.push({
			pathname: "/room/[id]",
			params: {
				id: room.id,
				title: room.title,
				host: room.host,
				circle: room.circle,
				hostPhone: room.hostPhone || userPhone,
				isHost: amIHost ? "1" : "0",
			},
		});
	};

	const toggleRsvp = (id: string) => {
		setRsvpIds((prev) =>
			prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
		);
	};

	const filteredRooms = rooms.filter((room) => {
		if (activeFilter === "live") return room.status === "live";
		if (activeFilter === "scheduled") return room.status === "scheduled";
		if (activeFilter === "circles") return myCircles.includes(room.circle);
		return true;
	});

	const featuredRoom = filteredRooms.find(
		(r) => r.featured && r.status === "live"
	);
	const feedRooms = filteredRooms.filter((r) => r.id !== featuredRoom?.id);
	const liveCount = rooms.filter((r) => r.status === "live").length;
	return (
		<SafeAreaView className="flex-1 bg-[#f8f9ff]" edges={["top"]}>
			{/* Top Header (Midnight Navy #1A2436 with Coral Action #f46b5b) */}
			<View className="h-16 px-5 bg-[#1A2436] flex-row items-center justify-between shadow-sm">
				<View className="flex-row items-center gap-2.5">
					<Image
						source={icons.icon}
						className="w-8 h-8 rounded-lg"
						resizeMode="cover"
					/>
					<View>
						<Text className="text-[19px] font-bold text-white leading-5">
							Voxa
						</Text>
						<Text className="text-[11px] font-semibold text-[#dce9ff] opacity-85 uppercase tracking-wider">
							Rooms
						</Text>
					</View>
				</View>

				<View className="flex-row items-center gap-2">
					<TouchableOpacity
						onPress={handleOpenCreateModal}
						activeOpacity={0.85}
						className="w-10 h-10 rounded-full bg-[#f46b5b] items-center justify-center shadow-sm"
					>
						<Ionicons name="add" size={23} color="#FFFFFF" />
					</TouchableOpacity>
					<TouchableOpacity
						onPress={() => router.push("/(tabs)/profile")}
						activeOpacity={0.85}
						className="w-9 h-9 rounded-full bg-[#aa352a] items-center justify-center"
					>
						<Ionicons name="person" size={17} color="#FFFFFF" />
					</TouchableOpacity>
				</View>
			</View>

			{/* Interactive Category Horizontal Filter Rail */}
			<View className="py-3 bg-[#f8f9ff] border-b border-[#e5eeff]">
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
				>
					<TouchableOpacity
						onPress={() => setActiveFilter("all")}
						className={`flex-row items-center gap-1.5 px-4 py-2 rounded-full ${
							activeFilter === "all" ? "bg-[#0b1c30]" : "bg-[#e5eeff]"
						}`}
					>
						<Text
							className={`text-[12px] font-semibold ${
								activeFilter === "all" ? "text-[#f8f9ff]" : "text-[#58413e]"
							}`}
						>
							All Rooms
						</Text>
						<View className="px-1.5 py-0.5 rounded-full bg-white/20">
							<Text
								className={`text-[10px] font-bold ${
									activeFilter === "all" ? "text-[#f8f9ff]" : "text-[#0b1c30]"
								}`}
							>
								{rooms.length}
							</Text>
						</View>
					</TouchableOpacity>

					<TouchableOpacity
						onPress={() => setActiveFilter("history")}
						className={`flex-row items-center gap-1.5 px-4 py-2 rounded-full ${
							activeFilter === "history" ? "bg-[#0b1c30]" : "bg-[#e5eeff]"
						}`}
					>
						<Ionicons
							name="time-outline"
							size={14}
							color={activeFilter === "history" ? "#f8f9ff" : "#58413e"}
						/>
						<Text
							className={`text-[12px] font-semibold ${
								activeFilter === "history" ? "text-[#f8f9ff]" : "text-[#58413e]"
							}`}
						>
							History ({activityHistory.length})
						</Text>
					</TouchableOpacity>

					<TouchableOpacity
						onPress={() => setActiveFilter("live")}
						className={`flex-row items-center gap-1.5 px-4 py-2 rounded-full ${
							activeFilter === "live" ? "bg-[#0b1c30]" : "bg-[#e5eeff]"
						}`}
					>
						<View className="w-2 h-2 rounded-full bg-[#f46b5b]" />
						<Text
							className={`text-[12px] font-semibold ${
								activeFilter === "live" ? "text-[#f8f9ff]" : "text-[#0b1c30]"
							}`}
						>
							Live Now
						</Text>
						<View className="px-1.5 py-0.5 rounded-full bg-[#f46b5b]/15">
							<Text className="text-[10px] font-bold text-[#f46b5b]">
								{liveCount}
							</Text>
						</View>
					</TouchableOpacity>

					<TouchableOpacity
						onPress={() => setActiveFilter("circles")}
						className={`flex-row items-center gap-1.5 px-4 py-2 rounded-full ${
							activeFilter === "circles" ? "bg-[#0b1c30]" : "bg-[#e5eeff]"
						}`}
					>
						<Ionicons
							name="people"
							size={14}
							color={activeFilter === "circles" ? "#f8f9ff" : "#58413e"}
						/>
						<Text
							className={`text-[12px] font-semibold ${
								activeFilter === "circles" ? "text-[#f8f9ff]" : "text-[#58413e]"
							}`}
						>
							My Circles
						</Text>
					</TouchableOpacity>

					<TouchableOpacity
						onPress={() => setActiveFilter("scheduled")}
						className={`flex-row items-center gap-1.5 px-4 py-2 rounded-full ${
							activeFilter === "scheduled" ? "bg-[#0b1c30]" : "bg-[#e5eeff]"
						}`}
					>
						<Ionicons
							name="calendar-outline"
							size={14}
							color={activeFilter === "scheduled" ? "#f8f9ff" : "#58413e"}
						/>
						<Text
							className={`text-[12px] font-semibold ${
								activeFilter === "scheduled"
									? "text-[#f8f9ff]"
									: "text-[#58413e]"
							}`}
						>
							Scheduled
						</Text>
					</TouchableOpacity>
				</ScrollView>
			</View>

			{/* Main Dynamic Feed */}
			<ScrollView
				refreshControl={
					<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
				}
				contentContainerStyle={{ padding: 20, paddingBottom: 110, gap: 16 }}
				showsVerticalScrollIndicator={false}
			>
				{activeFilter === "history" ? (
					activityHistory.length === 0 ? (
						<View className="p-6 rounded-2xl bg-white border border-[#dce9ff] items-center">
							<Ionicons name="time-outline" size={34} color="#aa352a" />
							<Text className="text-[16px] font-bold text-[#0b1c30] mt-2">
								No prayer watch history yet
							</Text>
							<Text className="text-[12px] text-[#58413e] text-center mt-1">
								Rooms you host or join will appear here automatically.
							</Text>
						</View>
					) : (
						activityHistory.map((item) => (
							<View
								key={item.id}
								className="rounded-2xl bg-white p-4 border border-[#e5eeff] flex-row items-center justify-between"
							>
								<View className="flex-1 pr-3">
									<View className="flex-row items-center gap-2 mb-1">
										<View className="px-2 py-0.5 rounded-full bg-[#e5eeff]">
											<Text className="text-[10px] font-bold text-[#0b1c30] uppercase">
												{item.action === "created" ? "Hosted" : item.action === "ended" ? "Ended" : "Joined"}
											</Text>
										</View>
										<Text className="text-[11px] text-[#555f73]">{item.circle}</Text>
									</View>
									<Text className="text-[15px] font-bold text-[#0b1c30]">
										{item.room_title}
									</Text>
									<Text className="text-[11px] text-[#58413e] mt-0.5">
										{new Date(item.timestamp).toLocaleString()}
									</Text>
								</View>

								<TouchableOpacity
									onPress={() => {
										setNewRoomName(item.room_title);
										handleOpenCreateModal();
									}}
									className="px-3.5 py-2 rounded-full bg-[#eff4ff]"
								>
									<Text className="text-[11px] font-bold text-[#0b1c30]">
										Restart
									</Text>
								</TouchableOpacity>
							</View>
						))
					)
				) : (

					<>
				{featuredRoom && (
					<View className="rounded-2xl bg-white p-4 border border-[#dce9ff] shadow-sm">
						<View className="flex-row items-center justify-between mb-3">
							<View className="flex-row items-center gap-2 px-3 py-1 rounded-full bg-[#f46b5b]/15">
								<View className="w-2 h-2 rounded-full bg-[#f46b5b]" />
								<Text className="text-[11px] font-bold text-[#f46b5b] tracking-wider uppercase">
									LIVE • {featuredRoom.listeners} LISTENING
								</Text>
							</View>

							<View className="flex-row items-end gap-1 h-4 px-2 py-0.5 rounded-full bg-[#eff4ff]">
								<View className="w-1 h-2.5 bg-[#f46b5b] rounded-full" />
								<View className="w-1 h-3.5 bg-[#f46b5b] rounded-full" />
								<View className="w-1 h-2 bg-[#d87e5f] rounded-full" />
								<View className="w-1 h-3.5 bg-[#f46b5b] rounded-full" />
							</View>
						</View>

						<Text className="text-[20px] font-bold text-[#0b1c30] tracking-tight">
							{featuredRoom.title}
						</Text>
						<Text className="text-[13px] text-[#58413e] mt-1">
							{featuredRoom.host} •{" "}
							<Text className="italic text-[#0b1c30]">
								{featuredRoom.topic}
							</Text>
						</Text>

						<View className="mt-4 pt-3 border-t border-[#eff4ff] flex-row items-center justify-between">
							<View className="flex-row items-center gap-2">
								<View className="w-9 h-9 rounded-full bg-[#f46b5b] items-center justify-center">
									<Ionicons name="mic" size={16} color="#FFFFFF" />
								</View>
								<View className="px-2.5 py-1 rounded-full bg-[#e5eeff]">
									<Text className="text-[11px] font-semibold text-[#0b1c30]">
										{featuredRoom.circle}
									</Text>
								</View>
							</View>

							<TouchableOpacity
								onPress={() => handleEnterRoom(featuredRoom)}
								activeOpacity={0.85}
								className="flex-row items-center gap-2 px-5 py-2.5 rounded-full bg-[#f46b5b]"
							>
								<Ionicons name="headset" size={16} color="#FFFFFF" />
								<Text className="text-white font-semibold text-[13px]">
									{isRoomHost(featuredRoom) ? "Resume" : "Join Room"}
								</Text>
							</TouchableOpacity>
						</View>
					</View>
				)}
				{/* Section Heading */}
				<View className="flex-row items-center justify-between pt-1">
					<View className="flex-row items-center gap-2">
						<Text className="text-[17px] font-bold text-[#0b1c30]">
							Community Stage
						</Text>
						<View className="w-2 h-2 rounded-full bg-[#f46b5b]" />
					</View>
					<Text className="text-[12px] font-medium text-[#555f73]">
						Updated real-time
					</Text>
				</View>

				{/* Room Feed Cards */}
				{filteredRooms.length === 0 ? (
					<View className="p-6 rounded-2xl bg-white border border-[#dce9ff] items-center">
						<Ionicons name="radio-outline" size={34} color="#aa352a" />
						<Text className="text-[16px] font-bold text-[#0b1c30] mt-2">
							No active prayer rooms yet
						</Text>
						<Text className="text-[12px] text-[#58413e] text-center mt-1 mb-4">
							Tap below to create a prayer room and invite your fellowship.
						</Text>
						<TouchableOpacity
							onPress={handleOpenCreateModal}
							className="px-5 py-2.5 rounded-full bg-[#f46b5b]"
						>
							<Text className="text-white font-bold text-[13px]">
								+ Create Prayer Room
							</Text>
						</TouchableOpacity>
					</View>
				) : (
					feedRooms.map((room) => {
						const isLive = room.status === "live";
						const isRsvped = rsvpIds.includes(room.id);

						return (
							<View
								key={room.id}
								className="rounded-2xl bg-white p-4 border border-[#e5eeff]"
							>
								<View className="flex-row items-start justify-between gap-2">
									<View className="flex-1">
										<View className="flex-row items-center gap-2 mb-1.5">
											{isLive ? (
												<View className="flex-row items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#e5eeff]">
													<View className="w-1.5 h-1.5 rounded-full bg-[#f46b5b]" />
													<Text className="text-[11px] font-bold text-[#aa352a]">
														LIVE • {room.listeners} Listening
													</Text>
												</View>
											) : (
												<View className="flex-row items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#d6e0f8]/60">
													<Ionicons
														name="time-outline"
														size={12}
														color="#555f73"
													/>
													<Text className="text-[11px] font-semibold text-[#555f73]">
														{room.scheduleLabel}
													</Text>
												</View>
											)}
											<Text className="text-[11px] font-medium text-[#555f73]">
												{room.circle}
											</Text>
										</View>

										<Text className="text-[16px] font-bold text-[#0b1c30]">
											{room.title}
										</Text>
										<Text className="text-[13px] text-[#58413e] mt-0.5">
											{room.topic}
										</Text>
									</View>

									<MaterialIcons
										name={isLive ? "graphic-eq" : "notifications-none"}
										size={20}
										color={isLive ? "#f46b5b" : "#58413e"}
									/>
								</View>

								<View className="mt-3 pt-2.5 border-t border-[#eff4ff] flex-row items-center justify-between">
									<Text className="text-[12px] font-semibold text-[#0b1c30]">
										Host: {room.host}
									</Text>

									{isLive ? (
										<TouchableOpacity
											onPress={() => handleEnterRoom(room)}
											className="px-4 py-1.5 rounded-full bg-[#d6e0f8]"
										>
											<Text className="text-[12px] font-bold text-[#111c2d]">
												Join Room
											</Text>
										</TouchableOpacity>
									) : (
										<TouchableOpacity
											onPress={() => toggleRsvp(room.id)}
											className={`flex-row items-center gap-1 px-3.5 py-1.5 rounded-full ${
												isRsvped ? "bg-[#f46b5b]" : "bg-[#e5eeff]"
											}`}
										>
											<Ionicons
												name={isRsvped ? "checkmark" : "notifications-outline"}
												size={14}
												color={isRsvped ? "#FFFFFF" : "#94492e"}
											/>
											<Text
												className={`text-[12px] font-semibold ${
													isRsvped ? "text-white" : "text-[#0b1c30]"
												}`}
											>
												{isRsvped ? "Set" : "Remind Me"}
											</Text>
										</TouchableOpacity>
									)}
								</View>
							</View>
						);
					})
				)}
					</>
				)}
				{/* Acoustic Atmosphere Footer Card */}
				<View className="mt-1 rounded-2xl bg-[#eff4ff] p-4 flex-row items-center gap-3">
					<View className="w-10 h-10 rounded-full bg-[#f46b5b]/15 items-center justify-center">
						<Ionicons name="radio" size={20} color="#f46b5b" />
					</View>
					<View className="flex-1">
						<Text className="text-[15px] font-bold text-[#0b1c30]">
							Crystal Clear Audio
						</Text>
						<Text className="text-[12px] text-[#58413e]">
							Spatial low-latency voice architecture active
						</Text>
					</View>
					<View className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
				</View>
			</ScrollView>
			{/* 2-Step Create & Invite Modal */}
			<Modal
				visible={createVisible}
				animationType="slide"
				transparent
				onRequestClose={handleCloseCreateModal}
			>
				<KeyboardAvoidingView behavior={Platform.OS === "ios" ? "height" : "padding"}
					className="flex-1">
				<View className="flex-1 justify-end bg-[#213145]/75">
					<View className="bg-white rounded-t-[28px] px-5 pt-3 pb-8 max-h-[90%]">
						<View className="w-10 h-1.5 rounded-full bg-[#d3e4fe] self-center mb-3" />

						<View className="flex-row items-start justify-between mb-4">
							<View>
								<Text className="text-[19px] font-bold text-[#0b1c30]">
									{createdRoom ? "Prayer Room Created!" : "Create a Prayer Room"}
								</Text>
								<Text className="text-[12px] text-[#555f73]">
									{createdRoom
										? "Step 2 of 2: Invite your fellowship & enter the stage"
										: "Step 1 of 2: Set room details before inviting members"}
								</Text>
							</View>
							<TouchableOpacity
								onPress={handleCloseCreateModal}
								className="w-8 h-8 rounded-full bg-[#eff4ff] items-center justify-center"
							>
								<Ionicons name="close" size={18} color="#58413e" />
							</TouchableOpacity>
						</View>

						{!createdRoom ? (
							/* STEP 1: CREATE ROOM FORM */
							<ScrollView showsVerticalScrollIndicator={false}>
								<Text className="text-[11px] font-bold text-[#555f73] uppercase tracking-wider mb-1.5">
									Room Name
								</Text>
								<View className="flex-row items-center bg-[#eff4ff] rounded-xl px-3.5 py-3 mb-4">
									<Ionicons
										name="radio"
										size={20}
										color="#f46b5b"
										style={{ marginRight: 8 }}
									/>
									<TextInput
										value={newRoomName}
										onChangeText={setNewRoomName}
										placeholder="e.g. 6 AM Morning Mercy Prayers"
										className="flex-1 text-[16px] font-semibold text-[#0b1c30]"
									/>
								</View>

								<Text className="text-[11px] font-bold text-[#555f73] uppercase tracking-wider mb-2">
									Acoustic Tags
								</Text>
								<View className="flex-row flex-wrap gap-2 mb-4">
									{ACOUSTIC_TAGS.map((tag) => {
										const active = selectedTag === tag;
										return (
											<TouchableOpacity
												key={tag}
												onPress={() => setSelectedTag(tag)}
												className={`px-3 py-1.5 rounded-full ${
													active ? "bg-[#f46b5b]" : "bg-[#dce9ff]"
												}`}
											>
												<Text
													className={`text-[12px] font-semibold ${
														active ? "text-white" : "text-[#0b1c30]"
													}`}
												>
													{tag}
												</Text>
											</TouchableOpacity>
										);
									})}
								</View>

								<View className="gap-2.5 mb-5">
									<TouchableOpacity
										onPress={() => setHostModeration((p) => !p)}
										className="flex-row items-center justify-between p-3 rounded-xl bg-[#eff4ff]"
									>
										<View className="flex-1 pr-3">
											<Text className="text-[14px] font-semibold text-[#0b1c30]">
												Host Moderation Mode
											</Text>
											<Text className="text-[11px] text-[#555f73]">
												Only host and co-hosts can unmute speakers or grant stage access
											</Text>
										</View>
										<Ionicons
											name={hostModeration ? "checkbox" : "square-outline"}
											size={24}
											color="#f46b5b"
										/>
									</TouchableOpacity>

									<TouchableOpacity
										onPress={() => setLowDataOpt((p) => !p)}
										className="flex-row items-center justify-between p-3 rounded-xl bg-[#eff4ff]"
									>
										<View className="flex-1 pr-3">
											<Text className="text-[14px] font-semibold text-[#0b1c30]">
												Low Data Optimization (Opus 16kbps)
											</Text>
											<Text className="text-[11px] text-[#555f73]">
												High-clarity Opus voice compression for stable audio on 3G
											</Text>
										</View>
										<Ionicons
											name={lowDataOpt ? "checkbox" : "square-outline"}
											size={24}
											color="#f46b5b"
										/>
									</TouchableOpacity>
								</View>

								<TouchableOpacity
									onPress={handleCreateRoomStep}
									disabled={creatingRoom}
									activeOpacity={0.9}
									className="w-full py-4 rounded-full bg-[#f46b5b] flex-row items-center justify-center gap-2"
								>
									{creatingRoom ? (
										<ActivityIndicator color="#FFFFFF" />
									) : (
										<>
											<Ionicons name="add-circle" size={20} color="#FFFFFF" />
											<Text className="text-white font-bold text-[15px]">
												Create Prayer Room
											</Text>
										</>
									)}
								</TouchableOpacity>
							</ScrollView>
						) : (
							/* STEP 2: INVITE USERS & ENTER STAGE */
							<View className="gap-3">
								<View className="p-4 rounded-2xl bg-[#eff4ff] border border-[#dce9ff]">
									<Text className="text-[16px] font-bold text-[#0b1c30]">
										{createdRoom.title}
									</Text>
									<Text className="text-[12px] text-[#555f73] mt-0.5">
										{createdRoom.circle} • Room ID: {createdRoom.id}
									</Text>
									<Text className="text-[12px] font-semibold text-[#aa352a] mt-2">
										{activeShareLink}
									</Text>
								</View>

								<TouchableOpacity
									onPress={handleShareWhatsApp}
									activeOpacity={0.85}
									className="w-full py-3.5 rounded-full bg-[#128C7E] flex-row items-center justify-center gap-2"
								>
									<Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />
									<Text className="text-white font-bold text-[14px]">
										Share Invite on WhatsApp
									</Text>
								</TouchableOpacity>

								<TouchableOpacity
									onPress={handleShareSystemLink}
									activeOpacity={0.85}
									className="w-full py-3 rounded-full bg-[#213145] flex-row items-center justify-center gap-2"
								>
									<Ionicons name="copy-outline" size={17} color="#eaf1ff" />
									<Text className="text-[#eaf1ff] font-semibold text-[13px]">
										Copy / Share Room Link
									</Text>
								</TouchableOpacity>

								<TouchableOpacity
									onPress={handleEnterCreatedStage}
									activeOpacity={0.9}
									className="w-full py-4 rounded-full bg-[#f46b5b] flex-row items-center justify-center gap-2 mt-1"
								>
									<Ionicons name="headset" size={20} color="#FFFFFF" />
									<Text className="text-white font-bold text-[15px]">
										Enter Live Stage Now
									</Text>
								</TouchableOpacity>
							</View>
						)}
					</View>
				</View>
				</KeyboardAvoidingView>
			</Modal>
		</SafeAreaView>
	);
}
