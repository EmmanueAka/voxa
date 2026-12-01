import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
	Alert,
	Image,
	Linking,
	ScrollView,
	Text,
	TouchableOpacity,
	View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { icons } from "../../constants";
import { getAudioCodecConfig } from "../../constants/audioConfig";
import {getCachedRooms, getUserSession, saveCachedRooms} from "../../db/sqlite";
import {endServerRoom, fetchRoomStatus, incrementRoomListener} from "../../constants/roomsApi";
import {CachedPrayerRoom} from "../../types";

interface StageSpeaker {
	id: string;
	name: string;
	role: "Host" | "Co-Host" | "Speaker";
	isSpeaking: boolean;
	isMuted: boolean;
}

interface AudienceMember {
	id: string;
	name: string;
	handRaised: boolean;
}

const INITIAL_SPEAKERS: StageSpeaker[] = [
	{
		id: "spk-1",
		name: "Pastor David",
		role: "Host",
		isSpeaking: true,
		isMuted: false,
	},
	{
		id: "spk-2",
		name: "Grace M.",
		role: "Co-Host",
		isSpeaking: false,
		isMuted: false,
	},
	{
		id: "spk-3",
		name: "Min. Mark",
		role: "Speaker",
		isSpeaking: false,
		isMuted: true,
	},
];

const INITIAL_LISTENERS: AudienceMember[] = [
	{ id: "lst-1", name: "Sarah", handRaised: true },
	{ id: "lst-2", name: "Kemi", handRaised: false },
	{ id: "lst-3", name: "Emmanuel", handRaised: true },
	{ id: "lst-4", name: "Chidi", handRaised: false },
	{ id: "lst-5", name: "Hannah", handRaised: false },
	{ id: "lst-6", name: "Blessing", handRaised: false },
	{ id: "lst-7", name: "Daniel", handRaised: false },
	{ id: "lst-8", name: "Tunde", handRaised: false },
];

export default function LivePrayerRoomScreen() {
	const { id, title, host, circle, isHost, hostPhone } = useLocalSearchParams<{
		id: string;
		title?: string;
		host?: string;
		circle?: string;
		isHost?: string;
		hostPhone?: string;
	}>();

	const session = getUserSession();
	const userIsHost = isHost === "1" || Boolean(session?.phone_number && hostPhone && session.phone_number === hostPhone)

	const roomTitle = title || "Voxa Live Stage";
	const roomHost = host || "Pastor David";
	const roomCircle = circle || "Grace Cathedral Fellowship";


	const [speakers, setSpeakers] = useState<StageSpeaker[]>(INITIAL_SPEAKERS);
	const [listeners, setListeners] =
		useState<AudienceMember[]>(INITIAL_LISTENERS);
	const [elapsedSeconds, setElapsedSeconds] = useState(2535); // 00:42:15
	const [lowDataMode, setLowDataMode] = useState(true);

	// Interactive Stage Controls
	const [isMuted, setIsMuted] = useState(!userIsHost);
	const [isHandRaised, setIsHandRaised] = useState(false);
	const [isSpeakerOut, setIsSpeakerOut] = useState(true);
	const [softHymnOn, setSoftHymnOn] = useState(true);
	const [allMutedByHost, setAllMutedByHost] = useState(false);
	const [toastMessage, setToastMessage] = useState<string | null>(null);
	useEffect(() => {
		const session = getUserSession();
		if (session) setLowDataMode(session.low_bandwidth === 1);

		if (userIsHost && session?.display_name) {
			setSpeakers([
				{
					id: "spk-self",
					name: session.display_name,
					role: "Host",
					isSpeaking: true,
					isMuted: false,
				},
				...INITIAL_SPEAKERS.slice(1),
			]);
		}
	}, [userIsHost]);

	useEffect(() => {
		const timer = setInterval(() => {
			setElapsedSeconds((prev) => prev + 1);
		}, 1000);
		return () => clearInterval(timer);
	}, []);

	const formatDuration = (totalSecs: number) => {
		const hrs = Math.floor(totalSecs / 3600);
		const mins = Math.floor((totalSecs % 3600) / 60);
		const secs = totalSecs % 60;
		const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
		return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
	};

	const triggerToast = (msg: string) => {
		setToastMessage(msg);
		setTimeout(() => {
			setToastMessage((curr) => (curr === msg ? null : curr));
		}, 2400);
	};

	const handleEndRoom = () => {
		Alert.alert(
			"End Prayer Watch?",
			"This will close the live audio room for all participants.",
			[
				{text: "Cancel", style: "cancel"},
				{
					text: "End Room",
					style: "destructive",
					onPress: async () => {
						try {
							if(id){
								await endServerRoom(id.toString());
								const remaining = getCachedRooms().filter((r) => r.id !== id);
								saveCachedRooms(remaining)
							}
						}catch (err){
							console.log(err);
						}
						triggerToast("🕊️ Prayer watch ended");
						setTimeout(() => {
							router.replace("/(tabs)/home");
						}, 350);
					},
				},
			]
		);
	};

	const handleToggleHandRaise = () => {
		const next = !isHandRaised;
		setIsHandRaised(next);
		triggerToast(
			next ? `✋ Hand raised! ${roomHost} notified` : "🙌 Hand lowered"
		);
	};

	const handleToggleMic = () => {
		const next = !isMuted;
		setIsMuted(next);
		triggerToast(next ? "🔇 Microphone muted" : "🎙️ You are on air");
	};

	const handleToggleSpeakerOut = () => {
		const next = !isSpeakerOut;
		setIsSpeakerOut(next);
		triggerToast(
			next ? "🔊 Switched to Speaker Phone" : "🎧 Switched to Bluetooth / Earpiece"
		);
	};

	const handleToggleMuteAll = () => {
		const next = !allMutedByHost;
		setAllMutedByHost(next);
		setSpeakers((prev) =>
			prev.map((s) =>
				s.role === "Host" ? s : { ...s, isMuted: next, isSpeaking: false }
			)
		);
		triggerToast(
			next ? "🛡️ All listeners & speakers muted" : "🎙️ Corporate prayer unmuted"
		);
	};

	const handlePromoteListener = (member: AudienceMember) => {
		if (!member.handRaised) return;
		Alert.alert(
			"Pass Microphone",
			`Invite ${member.name} to the stage to lead a prayer point?`,
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Pass Mic",
					onPress: () => {
						setListeners((prev) => prev.filter((l) => l.id !== member.id));
						setSpeakers((prev) => [
							...prev,
							{
								id: member.id,
								name: member.name,
								role: "Speaker",
								isSpeaking: true,
								isMuted: false,
							},
						]);
						triggerToast(`✨ ${member.name} joined the stage`);
					},
				},
			]
		);
	};

	const handleInviteWhatsApp = async () => {
		const slug = (id || "prayer-room").toString();
		const link = `https://prayroom.app{slug}`;
		const msg = encodeURIComponent(
			`🙏 Join our live prayer room now: *${roomTitle}*\nLed by ${roomHost}\n\nTap to drop in (Low-Data mode ready):\n${link}`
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

	const handleLeaveQuietly = () => {
		triggerToast("🕊️ Leaving prayer room peacefully...");
		setTimeout(() => {
			if (router.canGoBack()) {
				router.back();
			} else {
				router.replace("/(tabs)/home");
			}
		}, 350);
	};
	useEffect(() => {
		if (userIsHost || !id) return;

		const interval = setInterval(async () => {
			try {
				const statusData = await fetchRoomStatus(id.toString());
				if (statusData.status === "ended") {
					clearInterval(interval);
					const remaining = getCachedRooms().filter(
						(r) => r.id !== id.toString()
					);
					saveCachedRooms(remaining);
					Alert.alert(
						"Prayer Watch Ended",
						"The host has ended this prayer session.",
						[{ text: "OK", onPress: () => router.replace("/(tabs)/home") }]
					);
				}
			} catch {}
		}, 4000);

		return () => clearInterval(interval);
	}, [userIsHost, id]);


	const codec = getAudioCodecConfig(lowDataMode);
	return (
		<SafeAreaView className="flex-1 bg-[#070c14]" edges={["top", "bottom"]}>
			{/* Top Frosted Stage Header */}
			<View className="h-16 px-4 bg-[#f8f9ff] flex-row items-center justify-between border-b border-[#e5eeff]">
				<View className="flex-row items-center gap-2.5 flex-1 pr-2">
					<TouchableOpacity
						onPress={handleLeaveQuietly}
						activeOpacity={0.8}
						className="w-10 h-10 rounded-full items-center justify-center bg-[#eff4ff]"
					>
						<Ionicons name="chevron-down" size={22} color="#0b1c30" />
					</TouchableOpacity>

					<Image
						source={icons.icon}
						className="w-8 h-8 rounded-lg"
						resizeMode="cover"
					/>

					<View className="flex-1">
						<View className="flex-row items-center gap-1.5">
							<View className="w-2 h-2 rounded-full bg-[#f46b5b]" />
							<Text className="text-[10px] font-bold text-[#aa352a] uppercase tracking-wider">
								LIVE
							</Text>
						</View>
						<Text
							numberOfLines={1}
							className="text-[16px] font-bold text-[#0b1c30]"
						>
							{roomTitle}
						</Text>
					</View>
				</View>

				<View className="flex-row items-center gap-2">
					<TouchableOpacity
						onPress={handleInviteWhatsApp}
						activeOpacity={0.8}
						className="w-10 h-10 rounded-full items-center justify-center bg-[#eff4ff]"
					>
						<Ionicons name="share-outline" size={20} color="#555f73" />
					</TouchableOpacity>
					<View className="w-8 h-8 rounded-full bg-[#aa352a] items-center justify-center">
						<Ionicons name="person" size={16} color="#FFFFFF" />
					</View>
				</View>
			</View>

			{/* Floating Reaction Toast Banner */}
			{toastMessage && (
				<View className="absolute top-20 self-center z-50 px-4 py-2 rounded-full bg-[#1E293B] border border-white/15 shadow-xl">
					<Text className="text-[12px] font-semibold text-[#eaf1ff]">
						{toastMessage}
					</Text>
				</View>
			)}

			<ScrollView
				contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 16 }}
				showsVerticalScrollIndicator={false}
				className="bg-[#0d1522]"
			>
				{/* Room Info & Context Header Card */}
				<View className="gap-2">
					<View className="flex-row items-center justify-between">
						<View className="flex-row items-center gap-2">
							<View className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10">
								<View className="w-2 h-2 rounded-full bg-[#f46b5b]" />
								<Text className="text-[11px] font-bold text-white tracking-wider">
									{formatDuration(elapsedSeconds)}
								</Text>
							</View>

							<View className="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-white/5">
								<Ionicons name="leaf" size={12} color="#ffdbd0" />
								<Text className="text-[11px] font-semibold text-[#ffdbd0]">
									{lowDataMode ? "Low Data Mode" : "Standard Audio"}
								</Text>
							</View>
						</View>

						<TouchableOpacity
							onPress={handleInviteWhatsApp}
							activeOpacity={0.85}
							className="flex-row items-center gap-1 px-3 py-1.5 rounded-full bg-[#25D366]/20"
						>
							<Ionicons name="logo-whatsapp" size={14} color="#25D366" />
							<Text className="text-[11px] font-bold text-[#25D366]">
								Invite
							</Text>
						</TouchableOpacity>
					</View>

					<View className="flex-row items-center justify-between mt-0.5">
						<View className="flex-row items-center gap-1.5 flex-1 pr-2">
							<Ionicons name="people" size={14} color="#ffdbd0" />
							<Text
								numberOfLines={1}
								className="text-[12px] font-medium text-[#bdc7de]"
							>
								{roomCircle} • Daily Altar
							</Text>
						</View>

						<View className="flex-row items-center gap-1">
							<Ionicons name="headset" size={14} color="#bdc7de" />
							<Text className="text-[12px] font-medium text-[#bdc7de]">
								{speakers.length + listeners.length + 13} total
							</Text>
						</View>
					</View>
				</View>

				{/* Stage Section: Speakers Card */}
				<View className="rounded-2xl p-4 bg-[#1E293B]/85 border border-white/10 shadow-xl">
					<View className="flex-row items-center justify-between pb-4">
						<View className="flex-row items-center gap-2">
							<MaterialIcons name="graphic-eq" size={18} color="#f46b5b" />
							<Text className="text-[15px] font-bold text-white tracking-wide">
								Speakers
							</Text>
							<View className="px-2 py-0.5 rounded-full bg-[#f46b5b]/20">
								<Text className="text-[11px] font-bold text-[#f46b5b]">
									{speakers.length}
								</Text>
							</View>
						</View>

						<View className="flex-row items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/5">
							<View className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
							<Text className="text-[10px] font-semibold text-[#bdc7de]">
								Audio HD
							</Text>
						</View>
					</View>

					{/* Speakers Stage Row */}
					<View className="flex-row flex-wrap justify-around gap-y-4">
						{speakers.map((spk) => (
							<View key={spk.id} className="items-center w-[30%]">
								<View
									className={`relative w-20 h-20 rounded-full items-center justify-center mb-2 ${
										spk.isSpeaking && !spk.isMuted
											? "bg-[#f46b5b]/25 border-2 border-[#fbbf24]"
											: "bg-white/10 border border-white/15"
									}`}
								>
									<View className="w-16 h-16 rounded-full bg-[#1A2436] items-center justify-center">
										<Text className="text-[22px] font-bold text-white">
											{spk.name.charAt(0).toUpperCase()}
										</Text>
									</View>

									<View
										className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full items-center justify-center border-2 border-[#141C2B] ${
											spk.isMuted
												? "bg-[#3d475b]"
												: spk.isSpeaking
													? "bg-[#f46b5b]"
													: "bg-[#1E293B]"
										}`}
									>
										<Ionicons
											name={spk.isMuted ? "mic-off" : "mic"}
											size={12}
											color={spk.isMuted ? "#ffb4a9" : "#FFFFFF"}
										/>
									</View>
								</View>

								<Text
									numberOfLines={1}
									className="text-[13px] font-bold text-white text-center"
								>
									{spk.name}
								</Text>

								<View
									className={`mt-1 px-2 py-0.5 rounded-full ${
										spk.role === "Host" ? "bg-[#f46b5b]" : "bg-white/15"
									}`}
								>
									<Text
										className={`text-[10px] font-bold ${
											spk.role === "Host" ? "text-white" : "text-[#d9e2fb]"
										}`}
									>
										{spk.role}
									</Text>
								</View>

								<Text
									className={`text-[10px] font-medium mt-0.5 ${
										spk.isMuted
											? "text-[#ffb4a9]"
											: spk.isSpeaking
												? "text-[#ffb59c]"
												: "text-[#bdc7de]"
									}`}
								>
									{spk.isMuted
										? "Muted"
										: spk.isSpeaking
											? "Speaking..."
											: "Listening"}
								</Text>
							</View>
						))}
					</View>

					{/* Live Reactive Transcript / Prayer Focus */}
					<View className="mt-4 p-3 rounded-xl bg-white/5 flex-row items-start gap-2">
						<MaterialIcons
							name="graphic-eq"
							size={18}
							color="#f46b5b"
							style={{ marginTop: 1 }}
						/>
						<Text className="flex-1 text-[12px] leading-[18px] text-[#eff4ff] italic">
							"...Grant every home gathered this morning renewed strength,
							clarity of purpose, and an open ear to divine promptings."
						</Text>
					</View>
				</View>
				{/* Middle Section: Listeners Grid */}
				<View className="gap-3">
					<View className="flex-row items-center justify-between">
						<View className="flex-row items-center gap-2">
							<Text className="text-[16px] font-bold text-white">
								Listeners
							</Text>
							<View className="px-2 py-0.5 rounded-full bg-white/10">
								<Text className="text-[11px] font-bold text-white">
									{listeners.length + 13}
								</Text>
							</View>
						</View>
						<Text className="text-[11px] text-[#bdc7de]">
							Tap raised hand to pass mic
						</Text>
					</View>

					{/* Audience Grid (4-Column Layout on Mobile) */}
					<View className="flex-row flex-wrap justify-between gap-y-4 pt-1">
						{listeners.map((member) => (
							<TouchableOpacity
								key={member.id}
								onPress={() => handlePromoteListener(member)}
								activeOpacity={member.handRaised ? 0.75 : 1}
								className="w-[23%] items-center"
							>
								<View className="relative w-14 h-14 rounded-full bg-[#1E293B] items-center justify-center mb-1.5 border border-white/10">
									<Text className="text-[17px] font-bold text-white">
										{member.name.charAt(0)}
									</Text>

									{member.handRaised && (
										<View className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#fbbf24] items-center justify-center border-2 border-[#0d1522]">
											<Ionicons name="hand-left" size={12} color="#0b1c30" />
										</View>
									)}
								</View>

								<Text
									numberOfLines={1}
									className="text-[11px] font-medium text-white text-center"
								>
									{member.name}
								</Text>
								<Text
									className={`text-[10px] ${
										member.handRaised
											? "text-[#fcd34d] font-semibold"
											: "text-[#bdc7de]"
									}`}
								>
									{member.handRaised ? "Raised hand" : "Member"}
								</Text>
							</TouchableOpacity>
						))}
					</View>

					<View className="self-center px-3.5 py-1.5 rounded-full bg-white/5 mt-1">
						<Text className="text-[11px] font-semibold text-[#bdc7de]">
							+ 13 more listening quietly
						</Text>
					</View>
				</View>

				{/* Host Tools Ribbon (Compact Management Dock) */}
				<View className="rounded-xl px-3 py-2.5 bg-[#1A2436] border border-white/10 flex-row items-center justify-between gap-2">
					<TouchableOpacity
						onPress={handleToggleMuteAll}
						activeOpacity={0.8}
						className={`flex-row items-center gap-1.5 px-2.5 py-1.5 rounded-lg ${
							allMutedByHost ? "bg-[#ba1a1a]" : "bg-white/10"
						}`}
					>
						<Ionicons name="volume-mute" size={15} color="#ffb4a9" />
						<Text className="text-[11px] font-semibold text-white">
							{allMutedByHost ? "Unmute All" : "Mute All"}
						</Text>
					</TouchableOpacity>

					<TouchableOpacity
						onPress={() => {
							const next = !softHymnOn;
							setSoftHymnOn(next);
							triggerToast(
								next ? "🎹 Soft Hymn ON (20% Volume)" : "🎹 Soft Hymn OFF"
							);
						}}
						activeOpacity={0.8}
						className="flex-row items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5"
					>
						<Ionicons name="musical-notes" size={15} color="#ffdbd0" />
						<View>
							<Text className="text-[11px] font-semibold text-white leading-3">
								Soft Hymn
							</Text>
							<Text className="text-[9px] text-[#bdc7de]">
								{softHymnOn ? "20% Volume" : "Off"}
							</Text>
						</View>
						<View
							className={`w-2 h-2 rounded-full ml-1 ${
								softHymnOn ? "bg-emerald-400" : "bg-[#555f73]"
							}`}
						/>
					</TouchableOpacity>

					<View className="flex-row items-center gap-1">
						<Ionicons name="speedometer-outline" size={14} color="#bdc7de" />
						<Text className="text-[10px] font-semibold text-[#bdc7de]">
							{codec.maxBitrate / 1000} kbps
						</Text>
					</View>
				</View>
			</ScrollView>
			{/* Bottom Floating Control Dock */}
			<View className="absolute bottom-0 inset-x-0 px-5 pt-3 pb-6 bg-[#070c14] border-t border-white/10 flex-row items-center justify-between">
				{/* Leave Quietly Button */}
				{userIsHost ? (
					<TouchableOpacity
						onPress={handleEndRoom}
						activeOpacity={0.85}
						className="h-12 px-4 rounded-full bg-[#ba1a1a] flex-row items-center gap-1.5"
					>
						<Ionicons name="power" size={18} color="#FFFFFF" />
						<Text className="text-[13px] font-bold text-white">End Room</Text>
					</TouchableOpacity>
				) : (
					<TouchableOpacity
						onPress={handleLeaveQuietly}
						activeOpacity={0.85}
						className="h-12 px-4 rounded-full bg-[#f46b5b]/15 flex-row items-center gap-1.5"
					>
						<Ionicons name="exit-outline" size={19} color="#f46b5b" />
						<Text className="text-[13px] font-bold text-[#f46b5b]">Leave</Text>
					</TouchableOpacity>
				)}

				{/* Middle & Right Controls (Raise Hand, Audio Output, Mic Toggle) */}
				<View className="flex-row items-center gap-2.5">
					<TouchableOpacity
						onPress={handleToggleHandRaise}
						activeOpacity={0.85}
						className={`w-12 h-12 rounded-full items-center justify-center ${
							isHandRaised ? "bg-[#fbbf24]" : "bg-white/10"
						}`}
					>
						<Ionicons
							name="hand-left"
							size={20}
							color={isHandRaised ? "#0b1c30" : "#FFFFFF"}
						/>
					</TouchableOpacity>

					<TouchableOpacity
						onPress={handleToggleSpeakerOut}
						activeOpacity={0.85}
						className="w-12 h-12 rounded-full bg-white/10 items-center justify-center"
					>
						<Ionicons
							name={isSpeakerOut ? "volume-high" : "bluetooth"}
							size={20}
							color="#FFFFFF"
						/>
					</TouchableOpacity>

					<TouchableOpacity
						onPress={handleToggleMic}
						activeOpacity={0.9}
						className={`w-14 h-14 rounded-full items-center justify-center shadow-lg ${
							isMuted ? "bg-[#1E293B]" : "bg-[#f46b5b]"
						}`}
					>
						<Ionicons
							name={isMuted ? "mic-off" : "mic"}
							size={26}
							color="#FFFFFF"
						/>
					</TouchableOpacity>
				</View>
			</View>
		</SafeAreaView>
	);
}
