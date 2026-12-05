import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	KeyboardAvoidingView,
	Linking,
	Modal,
	Platform,
	RefreshControl,
	ScrollView,
	Text,
	TextInput,
	TouchableOpacity,
	View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
	createServerRoom,
	fetchLiveRooms,
	incrementRoomListener,
	startScheduledRoom,
} from "../../constants/roomsApi";
import {
	CachedPrayerRoom,
	getCachedRooms,
	getParsedCircles,
	getUserSession,
	saveCachedRooms,
} from "../../db/sqlite";
import { API_BASE_URL } from "../../services/authApi";

export default function ScheduleScreen() {
	const [watches, setWatches] = useState<CachedPrayerRoom[]>([]);
	const [remindedIds, setRemindedIds] = useState<string[]>([]);
	const [filterTab, setFilterTab] = useState<"all" | "reminded">("all");
	const [userName, setUserName] = useState("Member");
	const [userPhone, setUserPhone] = useState("");
	const [myCircles, setMyCircles] = useState<string[]>([]);
	const [refreshing, setRefreshing] = useState(false);
	const [saving, setSaving] = useState(false);

	// Schedule Watch Modal State
	const [modalVisible, setModalVisible] = useState(false);
	const [newTitle, setNewTitle] = useState("");
	const [newDay, setNewDay] = useState("Tomorrow");
	const [newTime, setNewTime] = useState("5:00 AM WAT");

	const loadScheduledWatches = async () => {
		const localScheduled = getCachedRooms().filter(
			(r) => r.status === "scheduled"
		);
		if (localScheduled.length > 0) setWatches(localScheduled);

		try {
			const allRemote = await fetchLiveRooms();
			saveCachedRooms(allRemote);
			setWatches(allRemote.filter((r) => r.status === "scheduled"));
		} catch {
			// Offline fallback already loaded from SQLite
		}
	};

	useFocusEffect(
		useCallback(() => {
			const session = getUserSession();
			if (session?.display_name) setUserName(session.display_name);
			if (session?.phone_number) setUserPhone(session.phone_number);
			setMyCircles(getParsedCircles());
			loadScheduledWatches();
		}, [])
	);

	const onRefresh = async () => {
		setRefreshing(true);
		await loadScheduledWatches();
		setRefreshing(false);
	};

	const toggleReminder = (id: string) => {
		setRemindedIds((prev) => {
			const exists = prev.includes(id);
			if (exists) {
				return prev.filter((item) => item !== id);
			}
			incrementRoomListener(id, userPhone, userName);
			Alert.alert(
				"Silent Alert Set",
				"You will receive a subtle 'Live Now' alert when this prayer watch begins."
			);
			return [...prev, id];
		});
	};

	const handleShareWatchWhatsApp = async (watch: CachedPrayerRoom) => {
		const link = `${API_BASE_URL}/join/${encodeURIComponent(watch.id)}`;
		const msg = encodeURIComponent(
			`⏰ *Prayer Watch Reminder*\n*${watch.title}*\n🕒 ${watch.scheduleLabel || "Upcoming Watch"}\n🙏 Circle: ${watch.circle}\n\nJoin our low-data audio prayer line:\n${link}`
		);

		try {
			await Linking.openURL("whatsapp://send?text=" + msg);
		} catch {
			Alert.alert(
				"WhatsApp Not Found",
				"Could not open WhatsApp on this device."
			);
		}
	};

	const handleStartScheduledWatch = async (watch: CachedPrayerRoom) => {
		await startScheduledRoom(watch.id);
		router.push({
			pathname: "/room/[id]",
			params: {
				id: watch.id,
				title: watch.title,
				host: watch.host,
				circle: watch.circle,
				hostPhone: watch.hostPhone || userPhone,
				isHost: "1",
			},
		});
	};

	const handleAddWatch = async () => {
		const cleanTitle = newTitle.trim();
		if (cleanTitle.length < 3) {
			Alert.alert(
				"Title Required",
				"Please enter a title for the prayer watch."
			);
			return;
		}

		const firstCircle =
			myCircles.length > 0 ? myCircles[0] : "Morning Prayer Circle";
		const label = `${newDay.trim() || "Tomorrow"} • ${newTime.trim() || "5:00 AM WAT"}`;

		setSaving(true);
		try {
			const created = await createServerRoom({
				title: cleanTitle,
				host_name: userName,
				host_phone: userPhone,
				topic: "Scheduled Prayer Watch",
				circle: firstCircle,
				host_moderation: true,
				low_bandwidth: true,
				status: "scheduled",
				schedule_label: label,
			});

			setWatches((prev) => [created, ...prev]);
			setRemindedIds((prev) => [created.id, ...prev]);
			setNewTitle("");
			setModalVisible(false);
		} catch (err: any) {
			Alert.alert(
				"Could Not Schedule Watch",
				err?.message || "Check your backend server connection."
			);
		} finally {
			setSaving(false);
		}
	};

	const displayedWatches = watches.filter((w) =>
		filterTab === "reminded" ? remindedIds.includes(w.id) : true
	);
	return (
		<SafeAreaView className="flex-1 bg-[#f8f9ff]" edges={["top"]}>
			{/* Top Midnight Navy Header */}
			<View className="h-16 px-5 bg-[#1A2436] flex-row items-center justify-between">
				<View>
					<Text className="text-[19px] font-bold text-white">
						Prayer Watches
					</Text>
					<Text className="text-[11px] font-semibold text-[#dce9ff] uppercase tracking-wider">
						Silent 'Live Now' Alerts
					</Text>
				</View>

				<TouchableOpacity
					onPress={() => setModalVisible(true)}
					activeOpacity={0.85}
					className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f46b5b]"
				>
					<Ionicons name="calendar" size={15} color="#FFFFFF" />
					<Text className="text-[12px] font-bold text-white">+ Schedule</Text>
				</TouchableOpacity>
			</View>

			{/* Filter Pills */}
			<View className="flex-row items-center gap-2 px-5 py-3 border-b border-[#e5eeff]">
				<TouchableOpacity
					onPress={() => setFilterTab("all")}
					className={`px-4 py-2 rounded-full ${
						filterTab === "all" ? "bg-[#0b1c30]" : "bg-[#e5eeff]"
					}`}
				>
					<Text
						className={`text-[12px] font-semibold ${
							filterTab === "all" ? "text-[#f8f9ff]" : "text-[#58413e]"
						}`}
					>
						All Watches ({watches.length})
					</Text>
				</TouchableOpacity>

				<TouchableOpacity
					onPress={() => setFilterTab("reminded")}
					className={`px-4 py-2 rounded-full ${
						filterTab === "reminded" ? "bg-[#0b1c30]" : "bg-[#e5eeff]"
					}`}
				>
					<Text
						className={`text-[12px] font-semibold ${
							filterTab === "reminded" ? "text-[#f8f9ff]" : "text-[#58413e]"
						}`}
					>
						My Reminders ({remindedIds.length})
					</Text>
				</TouchableOpacity>
			</View>

			<ScrollView
				refreshControl={
					<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
				}
				contentContainerStyle={{ padding: 20, paddingBottom: 110, gap: 14 }}
				showsVerticalScrollIndicator={false}
			>
				{displayedWatches.length === 0 ? (
					<View className="p-6 rounded-2xl bg-white border border-[#dce9ff] items-center">
						<Ionicons name="calendar-outline" size={32} color="#555f73" />
						<Text className="text-[15px] font-bold text-[#0b1c30] mt-2">
							{filterTab === "reminded"
								? "No reminders set yet"
								: "No scheduled prayer watches yet"}
						</Text>
						<Text className="text-[12px] text-[#58413e] text-center mt-1 mb-4">
							Schedule an early-morning or evening watch for your fellowship.
						</Text>
						<TouchableOpacity
							onPress={() => setModalVisible(true)}
							className="px-5 py-2.5 rounded-full bg-[#f46b5b]"
						>
							<Text className="text-white font-bold text-[13px]">
								+ Schedule Watch
							</Text>
						</TouchableOpacity>
					</View>
				) : (
					displayedWatches.map((watch) => {
						const isReminded = remindedIds.includes(watch.id);
						const isHostOfWatch =
							Boolean(userPhone) && watch.hostPhone === userPhone;

						return (
							<View
								key={watch.id}
								className="p-4 rounded-2xl bg-white border border-[#e5eeff]"
							>
								<View className="flex-row items-center justify-between mb-2">
									<View className="px-2.5 py-1 rounded-full bg-[#e5eeff]">
										<Text className="text-[11px] font-bold text-[#0b1c30]">
											{watch.scheduleLabel || "Upcoming Watch"}
										</Text>
									</View>

									<Text className="text-[11px] font-medium text-[#555f73]">
										{watch.listeners} RSVP
									</Text>
								</View>

								<Text className="text-[16px] font-bold text-[#0b1c30]">
									{watch.title}
								</Text>
								<Text className="text-[12px] text-[#58413e] mt-1">
									{watch.host} • {watch.circle}
								</Text>

								<View className="mt-3 pt-3 border-t border-[#eff4ff] flex-row items-center justify-between gap-2">
									{isHostOfWatch ? (
										<TouchableOpacity
											onPress={() => handleStartScheduledWatch(watch)}
											activeOpacity={0.85}
											className="flex-1 py-2.5 rounded-full bg-[#f46b5b] flex-row items-center justify-center gap-1.5"
										>
											<Ionicons name="mic" size={15} color="#FFFFFF" />
											<Text className="text-[12px] font-bold text-white">
												Go Live Now
											</Text>
										</TouchableOpacity>
									) : (
										<TouchableOpacity
											onPress={() => toggleReminder(watch.id)}
											activeOpacity={0.85}
											className={`flex-1 py-2.5 rounded-full flex-row items-center justify-center gap-1.5 ${
												isReminded ? "bg-[#f46b5b]" : "bg-[#e5eeff]"
											}`}
										>
											<Ionicons
												name={
													isReminded ? "notifications" : "notifications-outline"
												}
												size={15}
												color={isReminded ? "#FFFFFF" : "#aa352a"}
											/>
											<Text
												className={`text-[12px] font-bold ${
													isReminded ? "text-white" : "text-[#0b1c30]"
												}`}
											>
												{isReminded ? "Reminder Active" : "Remind Me"}
											</Text>
										</TouchableOpacity>
									)}

									<TouchableOpacity
										onPress={() => handleShareWatchWhatsApp(watch)}
										activeOpacity={0.85}
										className="px-4 py-2.5 rounded-full bg-[#128C7E] flex-row items-center gap-1.5"
									>
										<Ionicons name="logo-whatsapp" size={15} color="#FFFFFF" />
										<Text className="text-[12px] font-bold text-white">
											Share
										</Text>
									</TouchableOpacity>
								</View>
							</View>
						);
					})
				)}
			</ScrollView>

			{/* Schedule Prayer Watch Modal */}
			<Modal
				visible={modalVisible}
				animationType="slide"
				transparent
				onRequestClose={() => setModalVisible(false)}
			>
				<KeyboardAvoidingView
					behavior={Platform.OS === "ios" ? "height" : "padding"}
					className="flex-1"
				>
					<View className="flex-1 justify-end bg-[#213145]/75">
						<View className="bg-white rounded-t-[28px] px-5 pt-3 pb-8">
							<View className="w-10 h-1.5 rounded-full bg-[#d3e4fe] self-center mb-3" />

							<View className="flex-row items-center justify-between mb-4">
								<Text className="text-[18px] font-bold text-[#0b1c30]">
									Schedule Prayer Watch
								</Text>
								<TouchableOpacity
									onPress={() => setModalVisible(false)}
									className="w-8 h-8 rounded-full bg-[#eff4ff] items-center justify-center"
								>
									<Ionicons name="close" size={18} color="#58413e" />
								</TouchableOpacity>
							</View>

							<Text className="text-[11px] font-bold text-[#555f73] uppercase mb-1">
								Watch Title
							</Text>
							<TextInput
								value={newTitle}
								onChangeText={setNewTitle}
								placeholder="e.g. 5 AM Early Dawn Mercy Watch"
								className="bg-[#eff4ff] rounded-xl px-3.5 py-3 text-[15px] text-[#0b1c30] mb-3"
							/>

							<View className="flex-row gap-3 mb-5">
								<View className="flex-1">
									<Text className="text-[11px] font-bold text-[#555f73] uppercase mb-1">
										Day
									</Text>
									<TextInput
										value={newDay}
										onChangeText={setNewDay}
										placeholder="Tomorrow"
										className="bg-[#eff4ff] rounded-xl px-3.5 py-3 text-[14px] text-[#0b1c30]"
									/>
								</View>
								<View className="flex-1">
									<Text className="text-[11px] font-bold text-[#555f73] uppercase mb-1">
										Time
									</Text>
									<TextInput
										value={newTime}
										onChangeText={setNewTime}
										placeholder="5:00 AM WAT"
										className="bg-[#eff4ff] rounded-xl px-3.5 py-3 text-[14px] text-[#0b1c30]"
									/>
								</View>
							</View>

							<TouchableOpacity
								onPress={handleAddWatch}
								disabled={saving}
								activeOpacity={0.9}
								className="w-full py-3.5 rounded-full bg-[#f46b5b] items-center"
							>
								{saving ? (
									<ActivityIndicator color="#FFFFFF" />
								) : (
									<Text className="text-white font-bold text-[15px]">
										Save Prayer Watch
									</Text>
								)}
							</TouchableOpacity>
						</View>
					</View>
				</KeyboardAvoidingView>
			</Modal>
		</SafeAreaView>
	);
}
