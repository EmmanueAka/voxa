import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import {
	AudioSession,
	LiveKitRoom,
	useLocalParticipant,
	useParticipants,
	useRoomContext,
} from "@livekit/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { RoomEvent } from "livekit-client";
import { useCallback, useEffect, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	Image,
	Linking,
	PermissionsAndroid,
	Permission,
	Platform,
	ScrollView,
	Text,
	TouchableOpacity,
	View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { icons } from "../../constants";
import { getAudioCodecConfig } from "../../constants/audioConfig";
import {
	endServerRoom,
	fetchRoomAudioToken,
	grantStagePermission,
} from "../../constants/roomsApi";
import {
	getCachedRooms,
	getUserSession,
	saveCachedRooms,
} from "../../db/sqlite";
import { API_BASE_URL } from "../../services/authApi";

export default function LivePrayerRoomScreen() {
	const { id, title, host, circle, isHost, hostPhone } = useLocalSearchParams<{
		id: string;
		title?: string;
		host?: string;
		circle?: string;
		isHost?: string;
		hostPhone?: string;
	}>();
	const paramValue = (value: string | string[] | undefined, fallback: string) =>
		(Array.isArray(value) ? value[0] : value)?.trim() || fallback;
	const hostPhoneValue = paramValue(hostPhone, "");
	const isHostValue = paramValue(isHost, "");

	const session = getUserSession();
	const userIsHost =
		isHostValue === "1" ||
		Boolean(
			session?.phone_number &&
			hostPhoneValue &&
			session.phone_number === hostPhoneValue
		);

	const roomId = paramValue(id, "voxa-stage");
	const roomTitle = paramValue(title, "Voxa Live Stage");
	const roomHost = paramValue(host, "Pastor Host");
	const roomCircle = paramValue(circle, "Prayer Sanctuary");
	const lowDataMode = session ? session.low_bandwidth === 1 : true;
	const codec = getAudioCodecConfig(lowDataMode);

	const [lkToken, setLkToken] = useState<string | null>(null);
	const [lkUrl, setLkUrl] = useState<string | null>(null);
	const [connecting, setConnecting] = useState(true);

	useEffect(() => {
		let mounted = true;

		const setupAudioAndToken = async () => {
			try {
				if (Platform.OS === "android") {
					const permissionsToRequest: Permission[] = [
						PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
					];
					if (Number(Platform.Version) >= 31) {
						permissionsToRequest.push(
							PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
						);
					}
					const results = await PermissionsAndroid.requestMultiple(
						permissionsToRequest
					);
					if (
						results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] !==
						PermissionsAndroid.RESULTS.GRANTED
					) {
						Alert.alert(
							"Microphone Permission Needed",
							"Please allow microphone access in Settings to join the prayer stage."
						);
					}
				}

				// Configure loudspeaker by default for both Android & iOS
				await AudioSession.configureAudio({
					android: {
						preferredOutputList: ["speaker", "bluetooth", "headset", "earpiece"],
						audioTypeOptions: {
							manageAudioFocus: true,
							audioMode: "inCommunication",
							audioFocusMode: "gain",
							audioStreamType: "voiceCall",
							audioAttributesUsageType: "voiceCommunication",
							audioAttributesContentType: "speech",
						},
					},
					ios: {
						defaultOutput: "speaker",
					},
				});

				await AudioSession.startAudioSession();
				await AudioSession.selectAudioOutput("speaker").catch(() => {});

				const identity =
					session?.phone_number || "guest-" + Date.now().toString(36);
				const displayName = session?.display_name || "Sanctuary Member";

				const creds = await fetchRoomAudioToken(
					roomId,
					identity,
					displayName,
					userIsHost
				);

				if (mounted) {
					setLkToken(creds.token);
					setLkUrl(creds.url);
				}
			} catch (err: any) {
				Alert.alert(
					"Audio Connection Failed",
					err?.message || "Could not join live audio stream."
				);
				router.replace("/(tabs)/home");
			} finally {
				if (mounted) setConnecting(false);
			}
		};

		setupAudioAndToken();

		return () => {
			mounted = false;
			AudioSession.stopAudioSession();
		};
	}, [roomId, userIsHost]);

	if (connecting || !lkToken || !lkUrl) {
		return (
			<SafeAreaView className="flex-1 bg-[#070c14] items-center justify-center gap-3">
				<ActivityIndicator size="large" color="#f46b5b" />
				<Text className="text-[15px] font-semibold text-white">
					Joining Live Sanctuary Audio...
				</Text>
				<Text className="text-[12px] text-[#bdc7de]">
					{codec.label} ({codec.estimatedUsage})
				</Text>
			</SafeAreaView>
		);
	}

	return (
		<LiveKitRoom
			serverUrl={lkUrl}
			token={lkToken}
			connect={true}
			audio={userIsHost}
			video={false}
			options={{
				adaptiveStream: true,
				dynacast: true,
				publishDefaults: {
					dtx: codec.dtx,
					red: codec.red,
					audioPreset: {
						maxBitrate: codec.maxBitrate,
					},
				},
			}}
		>
			<SanctuaryStageContent
				roomId={roomId}
				roomTitle={roomTitle}
				roomHost={roomHost}
				roomCircle={roomCircle}
				hostPhoneValue={hostPhoneValue}
				userIsHost={userIsHost}
				lowDataMode={lowDataMode}
			/>
		</LiveKitRoom>
	);
}

interface StageProps {
	roomId: string;
	roomTitle: string;
	roomHost: string;
	roomCircle: string;
	hostPhoneValue: string;
	userIsHost: boolean;
	lowDataMode: boolean;
}

function SanctuaryStageContent({
	                               roomId,
	                               roomTitle,
	                               roomHost,
	                               roomCircle,
	                               hostPhoneValue,
	                               userIsHost,
	                               lowDataMode,
                               }: StageProps) {
	const room = useRoomContext();
	const participants = useParticipants();
	const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();

	const [elapsedSeconds, setElapsedSeconds] = useState(0);
	const [isHandRaised, setIsHandRaised] = useState(false);
	const [raisedIdentities, setRaisedIdentities] = useState<string[]>([]);
	const [speakerPhones, setSpeakerPhones] = useState<string[]>([]);
	const [isSpeakerOut, setIsSpeakerOut] = useState(true);
	const [softHymnOn, setSoftHymnOn] = useState(false);
	const [allMutedByHost, setAllMutedByHost] = useState(false);
	const [toastMessage, setToastMessage] = useState<string | null>(null);

	const codec = getAudioCodecConfig(lowDataMode);
	const triggerToast = useCallback((msg: string) => {
		setToastMessage(msg);
		setTimeout(() => {
			setToastMessage((curr) => (curr === msg ? null : curr));
		}, 2400);
	}, []);

	const getParticipantAvatar = (participant: any): string | null => {
		try {
			if(!participant?.metadata) return null;
			return JSON.parse(participant.metadata).avatar_url || null;
		}catch{
			return null;
		}
	};
	useEffect(() => {
		const timer = setInterval(() => {
			setElapsedSeconds((prev) => prev + 1);
		}, 1000);
		return () => clearInterval(timer);
	}, []);

	useEffect(() => {
		if (!room) return;

		// 1. Single source of truth for Stage vs. Audience permissions
		const handlePermissionsChanged = (
			prevPermissions: any,
			participant: any
		) => {
			const canPublishNow = Boolean(participant?.permissions?.canPublish);
			const id = participant?.identity;
			if (!id) return;

			if (canPublishNow) {
				setRaisedIdentities((prev) => prev.filter((item) => item !== id));
				setSpeakerPhones((prev) => Array.from(new Set([...prev, id])));

				// If it's the local user, enable mic AFTER LiveKit confirms permission
				if (id === localParticipant?.identity) {
					setIsHandRaised(false);
					localParticipant
						.setMicrophoneEnabled(true)
						.then(() => triggerToast("🎙️ You're on stage! Microphone is live."))
						.catch(() =>
							triggerToast("🎙️ You're on stage! Tap the mic button to speak.")
						);
				}
			} else {
				setSpeakerPhones((prev) => prev.filter((item) => item !== id));
				if (id === localParticipant?.identity) {
					localParticipant.setMicrophoneEnabled(false).catch(() => {});
					triggerToast("🙏 You've returned to the audience.");
				}
			}
		};




		// 2. Keep DataReceived for Hand Raises, Mute All, and Room Ended
		const handleData = (payload: Uint8Array, participant: any) => {
			try {
				const text = new TextDecoder().decode(payload);
				const msg = JSON.parse(text);
				const senderId = participant?.identity || "";

				if (msg.type === "HAND_RAISE") {
					setRaisedIdentities((prev) =>
						msg.raised
							? Array.from(new Set([...prev, senderId]))
							: prev.filter((id) => id !== senderId)
					);
					if (msg.raised && userIsHost) {
						triggerToast(
							"✋ " + (participant?.name || "Member") + " raised hand"
						);
					}
				}

				if (msg.type === "MUTE_ALL" && !userIsHost) {
					localParticipant?.setMicrophoneEnabled(false);
					triggerToast("🛡️ Host muted microphones for Scripture reading");
				}

				if (msg.type === "ROOM_ENDED" && !userIsHost) {
					room.disconnect();
					const remaining = getCachedRooms().filter((r) => r.id !== roomId);
					saveCachedRooms(remaining);
					Alert.alert(
						"Prayer Watch Ended",
						"The host has ended this prayer session.",
						[{ text: "OK", onPress: () => router.replace("/(tabs)/home") }]
					);
				}
			} catch {}
		};

		room.on(RoomEvent.ParticipantPermissionsChanged, handlePermissionsChanged);
		room.on(RoomEvent.DataReceived, handleData);

		return () => {
			room.off(RoomEvent.ParticipantPermissionsChanged, handlePermissionsChanged);
			room.off(RoomEvent.DataReceived, handleData);
		};
	}, [room, localParticipant, userIsHost, roomId, triggerToast]);


	const sendDataPacket = (obj: Record<string, any>) => {
		if (!localParticipant) return;
		const bytes = new TextEncoder().encode(JSON.stringify(obj));
		localParticipant.publishData(bytes, { reliable: true }).catch(() => {});
	};

	const formatDuration = (totalSecs: number) => {
		const hrs = Math.floor(totalSecs / 3600);
		const mins = Math.floor((totalSecs % 3600) / 60);
		const secs = totalSecs % 60;
		const pad = (n: number) => (n < 10 ? "0" + n : "" + n);
		return pad(hrs) + ":" + pad(mins) + ":" + pad(secs);
	};

	const handleToggleMic = async () => {
		if (!localParticipant) return;
		const canSpeak =
			userIsHost ||
			Boolean(localParticipant.permissions?.canPublish) ||
			speakerPhones.includes(localParticipant.identity);

		if (!canSpeak) {
			Alert.alert(
				"Listener Mode",
				"Tap the Hand Raise button first so the host can pass you the microphone."
			);
			return;
		}

		const next = !isMicrophoneEnabled;
		await localParticipant.setMicrophoneEnabled(next);
		triggerToast(next ? "🎙️ You are live on stage" : "🔇 Microphone muted");
	};

	const handleToggleHandRaise = () => {
		const next = !isHandRaised;
		setIsHandRaised(next);
		sendDataPacket({ type: "HAND_RAISE", raised: next });
		triggerToast(
			next ? "✋ Hand raised! " + roomHost + " notified" : "🙌 Hand lowered"
		);
	};

	const handleToggleMuteAll = () => {
		const next = !allMutedByHost;
		setAllMutedByHost(next);
		if (next) {
			sendDataPacket({ type: "MUTE_ALL" });
		}
		triggerToast(
			next ? "🛡️ Broadcasted Mute All to room" : "🎙️ Corporate prayer unmuted"
		);
	};

	const handlePassMic = (targetIdentity: string, targetName: string) => {
		if (!userIsHost) return;
		Alert.alert(
			"Pass Microphone",
			"Invite " + targetName + " to lead a prayer point?",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Pass Mic",
					onPress: async () => {
						try {
							await grantStagePermission(roomId, targetIdentity, true);
							setRaisedIdentities((prev) =>
								prev.filter((id) => id !== targetIdentity)
							);
							triggerToast("✨ Passed mic to " + targetName);
						} catch (err: any) {
							Alert.alert(
								"Could Not Pass Mic",
								err?.message || "Failed to update speaker permissions."
							);
						}
					},
				},
			]
		);
	};

	const handleRevokeMic = (targetIdentity: string, targetName: string) => {
		if (!userIsHost || targetIdentity === localParticipant?.identity) return;
		Alert.alert(
			"Move to Audience",
			"Mute " + targetName + " and return them to Listeners?",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Move to Audience",
					style: "destructive",
					onPress: async () => {
						try {
							await grantStagePermission(roomId, targetIdentity, false);
							setSpeakerPhones((prev) =>
								prev.filter((id) => id !== targetIdentity)
							);
							sendDataPacket({ type: "REVOKE_STAGE", targetIdentity });
							triggerToast("🔇 Moved " + targetName + " to audience");
						} catch (err: any) {
							Alert.alert(
								"Action Failed",
								err?.message || "Could not update speaker permissions."
							);
						}
					},
				},
			]
		);
	};

	const handleEndRoom = () => {
		Alert.alert(
			"End Prayer Watch?",
			"This will close the live audio room for all participants.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "End Room",
					style: "destructive",
					onPress: async () => {
						sendDataPacket({ type: "ROOM_ENDED" });
						try {
							await endServerRoom(roomId);
							const remaining = getCachedRooms().filter((r) => r.id !== roomId);
							saveCachedRooms(remaining);
						} catch {}
						room?.disconnect();
						router.replace("/(tabs)/home");
					},
				},
			]
		);
	};

	const handleLeaveQuietly = () => {
		room?.disconnect();
		if (router.canGoBack()) {
			router.back();
		} else {
			router.replace("/(tabs)/home");
		}
	};

	const handleInviteWhatsApp = async () => {
		const link = `${API_BASE_URL}/join/${encodeURIComponent(roomId)}`;
		const msg = encodeURIComponent(
			`🙏 Join our live prayer room now: *${roomTitle}*\nLed by ${roomHost}\n\nTap to drop in (Low-Data mode ready):\n${link}`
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

	const stageParticipants = participants.filter(
		(p) =>
			p.permissions?.canPublish ||
			speakerPhones.includes(p.identity) ||
			p.isSpeaking
	);

	const audienceParticipants = participants.filter(
		(p) => !stageParticipants.some((sp) => sp.identity === p.identity)
	);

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
								LIVE AUDIO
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

				<TouchableOpacity
					onPress={handleInviteWhatsApp}
					activeOpacity={0.85}
					className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#128C7E]"
				>
					<Ionicons name="logo-whatsapp" size={15} color="#FFFFFF" />
					<Text className="text-[12px] font-bold text-white">Invite</Text>
				</TouchableOpacity>
			</View>

			{/* Floating Toast Banner */}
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
				{/* Room Info & Bandwidth Header */}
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
									{codec.label}
								</Text>
							</View>
						</View>

						<View className="flex-row items-center gap-1">
							<Ionicons name="headset" size={14} color="#bdc7de" />
							<Text className="text-[12px] font-medium text-[#bdc7de]">
								{participants.length} live
							</Text>
						</View>
					</View>

					<View className="flex-row items-center gap-1.5">
						<Ionicons name="people" size={14} color="#ffdbd0" />
						<Text className="text-[12px] font-medium text-[#bdc7de]">
							{roomCircle} • {codec.estimatedUsage}
						</Text>
					</View>
				</View>

				{/* Live Speakers Stage Card */}
				<View className="rounded-2xl p-4 bg-[#1E293B]/85 border border-white/10 shadow-xl">
					<View className="flex-row items-center justify-between pb-4">
						<View className="flex-row items-center gap-2">
							<MaterialIcons name="graphic-eq" size={18} color="#f46b5b" />
							<Text className="text-[15px] font-bold text-white tracking-wide">
								Speakers
							</Text>
							<View className="px-2 py-0.5 rounded-full bg-[#f46b5b]/20">
								<Text className="text-[11px] font-bold text-[#f46b5b]">
									{stageParticipants.length}
								</Text>
							</View>
						</View>

						<View className="flex-row items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/5">
							<View className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
							<Text className="text-[10px] font-semibold text-[#bdc7de]">
								WebRTC Connected
							</Text>
						</View>
					</View>

					<View className="flex-row flex-wrap justify-around gap-y-4">
						{stageParticipants.map((p) => {
							const name = p.name || p.identity;
							const avatarUrl = getParticipantAvatar(p)
							const isMuted = !p.isMicrophoneEnabled;
							const isMe = p.identity === localParticipant?.identity;
							const isActualHost =
								(isMe && userIsHost) ||
								(Boolean(hostPhoneValue) && p.identity === hostPhoneValue);
							const canRevoke = userIsHost && !isMe;

							return (
								<TouchableOpacity
									key={p.identity}
									onPress={() =>
										canRevoke ? handleRevokeMic(p.identity, name) : undefined
									}
									activeOpacity={canRevoke ? 0.75 : 1}
									className={`${isActualHost ? "w-[28%]" : "w-[23%]"} items-center justify-end`}
								>
									<View className={`relative ${isActualHost ? "w-20 h-20" : "w-16 h-16" } rounded-full overflow-hidden items-center justify-cente mb-2 border-2 ${
										p.isSpeaking
											? "bg-[#f46b5b]/30 border-[#f46b5b]"
											: isActualHost
												? "bg-[#263449] border-[#f46b5b]/60"
												: "bg-[#263449] border-white/10"
									}`}
									>
										{avatarUrl ? (
											<Image  source={{uri: avatarUrl}} className="w-full h-full" resizeMode='cover' />
										): (

										<Text className="text-[21px] font-bold text-white">
											{name.charAt(0).toUpperCase()}
										</Text>
										)}
									</View>
									<Text
										numberOfLines={1}
										className={`${
											isActualHost ? "text-[13px]" : "text-[12px]"
										} font-bold text-white text-center`}
									>
										{name}
									</Text>
									<Text className={`text-[10px] ${
										isActualHost
											? "text-[#f46b5b] font-semibold"
											: "text-[#bdc7de]"
									}`}>
										{isActualHost ? "Host" : isMuted ? "Muted" : "Speaking"}
									</Text>
								</TouchableOpacity>
							);
						})}
					</View>
				</View>

				{/* Listeners Audience Grid */}
				<View className="gap-3">
					<View className="flex-row items-center justify-between">
						<View className="flex-row items-center gap-2">
							<Text className="text-[16px] font-bold text-white">
								Listeners
							</Text>
							<View className="px-2 py-0.5 rounded-full bg-white/10">
								<Text className="text-[11px] font-bold text-white">
									{audienceParticipants.length}
								</Text>
							</View>
						</View>
						{userIsHost && (
							<Text className="text-[11px] text-[#bdc7de]">
								Tap raised hand to pass mic
							</Text>
						)}
					</View>

					{audienceParticipants.length === 0 ? (
						<View className="p-4 rounded-2xl bg-white/5 items-center">
							<Text className="text-[12px] text-[#bdc7de]">
								Share the WhatsApp link above so church members can drop in.
							</Text>
						</View>
					) : (
						<View className="flex-row flex-wrap justify-between gap-y-4 pt-1">
							{audienceParticipants.map((member) => {
								const name = member.name || member.identity;
								const avatarUrl = getParticipantAvatar(member)
								const handRaised = raisedIdentities.includes(member.identity);

								return (
									<TouchableOpacity
										key={member.identity}
										onPress={() => userIsHost ? handlePassMic(member.identity, name) : undefined}
										activeOpacity={userIsHost ? 0.75 : 1}
										className="w-[23%] items-center"
									>
										<View className="relative w-14 h-14  mb-1.5 ">
											<View className='w-full h-full rounded-full overflow-hidden bg-[#1e293b] items-center justify-center border border-white/10'>
												{avatarUrl ? (
													<Image source={{ uri: avatarUrl}} className='w-full h-full' resizeMode='cover'/>
												) : (

											<Text className="text-[17px] font-bold text-white">
												{name.charAt(0).toUpperCase()}
											</Text>
												)}

											</View>

											{handRaised && (
												<View className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#fbbf24] items-center justify-center border-2 border-[#0d1522]">
													<Ionicons name="hand-left" size={12} color="#0b1c30" />
												</View>
											)}
										</View>

										<Text
											numberOfLines={1}
											className="text-[11px] font-medium text-white text-center"
										>
											{name}
										</Text>
										<Text
											className={`text-[10px] ${
												handRaised
													? "text-[#fcd34d] font-semibold"
													: "text-[#bdc7de]"
											}`}
										>
											{handRaised ? "Raised hand" : "Listening"}
										</Text>
									</TouchableOpacity>
								);
							})}
						</View>
					)}
				</View>

				{/* Host Tools Ribbon */}
				{userIsHost && (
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
								triggerToast(next ? "🎹 Soft Hymn ON" : "🎹 Soft Hymn OFF");
							}}
							activeOpacity={0.8}
							className="flex-row items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5"
						>
							<Ionicons name="musical-notes" size={15} color="#ffdbd0" />
							<Text className="text-[11px] font-semibold text-white">
								Soft Hymn {softHymnOn ? "ON" : "OFF"}
							</Text>
						</TouchableOpacity>

						<View className="flex-row items-center gap-1">
							<Ionicons name="speedometer-outline" size={14} color="#bdc7de" />
							<Text className="text-[10px] font-semibold text-[#bdc7de]">
								{codec.maxBitrate / 1000} kbps
							</Text>
						</View>
					</View>
				)}
			</ScrollView>

			{/* Bottom Floating Control Dock */}
			<View className="absolute bottom-0 inset-x-0 px-5 pt-3 pb-6 bg-[#070c14] border-t border-white/10 flex-row items-center justify-between">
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

				<View className="flex-row items-center gap-2.5">
					{!userIsHost && (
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
					)}

					<TouchableOpacity
						onPress={() => {
							const next = !isSpeakerOut;
							setIsSpeakerOut(next);
							triggerToast(next ? "🔊 Speaker Phone" : "🎧 Earpiece / Bluetooth");
						}}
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
							!isMicrophoneEnabled ? "bg-[#1E293B]" : "bg-[#f46b5b]"
						}`}
					>
						<Ionicons
							name={!isMicrophoneEnabled ? "mic-off" : "mic"}
							size={26}
							color="#FFFFFF"
						/>
					</TouchableOpacity>
				</View>
			</View>
		</SafeAreaView>
	);
}
