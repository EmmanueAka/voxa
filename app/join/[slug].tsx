import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
	ActivityIndicator,
	Image,
	Text,
	TouchableOpacity,
	View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { icons } from "../../constants";
import {
	CachedPrayerRoom,
	getCachedRooms,
	getUserSession,
} from "../../db/sqlite";
import {fetchLiveRooms, incrementRoomListener} from "../../constants/roomsApi";


export default function JoinInviteDeepLinkScreen() {
	const { slug } = useLocalSearchParams<{ slug: string }>();
	const cleanSlug = (
		Array.isArray(slug) ? slug[0] : slug || "morning-mercy-prayers"
	)
		.trim()
		.replace(/^\/+|\/+$/g, "");

	const [loading, setLoading] = useState(true);
	const [matchedRoom, setMatchedRoom] = useState<CachedPrayerRoom | null>(null);
	const [isLoggedIn, setIsLoggedIn] = useState(false);
	const [userName, setUserName] = useState("");

	useEffect(() => {
		const resolveInvite = async () => {
			try {
				const session = getUserSession();
				const verified = Boolean(
					session && session.is_verified === 1 && session.display_name
				);
				setIsLoggedIn(verified);
				if (session?.display_name) setUserName(session.display_name);

				// Fetch rooms from FastAPI (fallback to SQLite cache)
				let allRooms = getCachedRooms();
				try {
					allRooms = await fetchLiveRooms();
				} catch {}

				const found =
					allRooms.find(
						(r) =>
							r.id.toLowerCase() === cleanSlug.toLowerCase()
					) ||
					allRooms.find(
						(r) =>
							r.title
								.toLowerCase()
								.replace(/[^a-z0-9]+/g, "-")
								.replace(/(^-|-$)/g, "") === cleanSlug.toLowerCase()
					) ||
					allRooms.find((r) =>
						r.id.toLowerCase().startsWith(cleanSlug.toLowerCase())
					) ||
					null;

				setMatchedRoom(found);
			} finally {
				setLoading(false);
			}
		};

		resolveInvite();
	}, [cleanSlug]);
	const readableTitle =
		matchedRoom?.title ||
		cleanSlug
			.split("-")
			.map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
			.join(" ");

	const handleJoinNow = () => {
		if (!matchedRoom) {
			return;
		}

		if (!isLoggedIn) {
			// Guide new user through quick phone entry first
			router.replace("/(onboarding)/send-verification");
			return;
		}

		const roomId = matchedRoom?.id || cleanSlug;
		incrementRoomListener(roomId);

		router.replace({
			pathname: "/room/[id]",
			params: {
				id: roomId,
				title: readableTitle,
				host: matchedRoom?.host || "Pastor Host",
				circle: matchedRoom?.circle || "Prayer Sanctuary",
			},
		});
	};

	return (
		<SafeAreaView className="flex-1 bg-[#f8f9ff]" edges={["top", "bottom"]}>
			{/* Top Midnight Navy Header */}
			<View className="h-16 px-5 bg-[#1A2436] flex-row items-center justify-between">
				<View className="flex-row items-center gap-2.5">
					<Image
						source={icons.icon}
						className="w-8 h-8 rounded-lg"
						resizeMode="cover"
					/>
					<View>
						<Text className="text-[18px] font-bold text-white leading-5">
							Voxa
						</Text>
						<Text className="text-[10px] font-semibold text-[#dce9ff] uppercase tracking-wider">
							Sanctuary Invite
						</Text>
					</View>
				</View>

				<TouchableOpacity
					onPress={() =>
						router.replace(
							isLoggedIn ? "/(tabs)/home" : "/(onboarding)/welcome"
						)
					}
					className="px-3.5 py-1.5 rounded-full bg-white/10"
				>
					<Text className="text-[12px] font-semibold text-white">Home</Text>
				</TouchableOpacity>
			</View>
			<View className="flex-1 justify-center px-5">
				{loading ? (
					<View className="items-center gap-3">
						<ActivityIndicator size="large" color="#f46b5b" />
						<Text className="text-[14px] font-medium text-[#555f73]">
							Connecting to prayer sanctuary...
						</Text>
					</View>
				) : (
					<View className="rounded-3xl bg-white p-6 border border-[#dce9ff] shadow-md">
						{/* Live Pill */}
						<View className="self-start flex-row items-center gap-2 px-3 py-1 rounded-full bg-[#f46b5b]/15 mb-4">
							<View className="w-2 h-2 rounded-full bg-[#f46b5b]" />
							<Text className="text-[11px] font-bold text-[#aa352a] uppercase tracking-wider">
								{matchedRoom?.status === "live"
									? `LIVE NOW • ${matchedRoom.listeners} LISTENING`
									: "PRAYER WATCH INVITE"}
							</Text>
						</View>

						{/* Acoustic Icon */}
						<View className="w-16 h-16 rounded-2xl bg-[#eff4ff] items-center justify-center mb-4">
							<MaterialIcons name="graphic-eq" size={32} color="#f46b5b" />
						</View>

						<Text className="text-[24px] leading-[30px] font-bold text-[#0b1c30]">
							{readableTitle}
						</Text>

						<Text className="text-[14px] text-[#58413e] mt-1.5">
							Hosted by{" "}
							<Text className="font-bold text-[#0b1c30]">
								{matchedRoom?.host || "Church Prayer Team"}
							</Text>{" "}
							• {matchedRoom?.circle || "Fellowship Line"}
						</Text>

						{/* Low-Data Audio Guarantee Box */}
						<View className="mt-5 p-3.5 rounded-2xl bg-[#eff4ff] flex-row items-center gap-3">
							<Ionicons name="leaf" size={20} color="#128C7E" />
							<View className="flex-1">
								<Text className="text-[13px] font-bold text-[#0b1c30]">
									Audio-Only • Ultra-Low Data
								</Text>
								<Text className="text-[11px] text-[#555f73]">
									Uses under 15 MB/hr on 2G/3G. No camera or video pressure.
								</Text>
							</View>
						</View>

						{/* Primary CTA */}
						<TouchableOpacity
							onPress={handleJoinNow}
							activeOpacity={0.9}
							disabled={!matchedRoom}
							className={`mt-6 w-full py-4 rounded-full flex-row items-center justify-center gap-2 shadow-sm ${
								matchedRoom ? "bg-[#f46b5b]" : "bg-[#aab3c2]"
							}`}
						>
							<Ionicons
								name={
									!matchedRoom
										? "alert-circle"
										: isLoggedIn
											? "headset"
											: "arrow-forward"
								}
								size={20}
								color="#FFFFFF"
							/>
							<Text className="text-white font-bold text-[15px]">
								{!matchedRoom
									? "Room Not Available"
									: isLoggedIn
										? `Drop In as ${userName}`
										: "Verify Phone & Join Room"}
							</Text>
						</TouchableOpacity>

						<TouchableOpacity
							onPress={() =>
								router.replace(
									isLoggedIn ? "/(tabs)/home" : "/(onboarding)/welcome"
								)
							}
							className="mt-3 py-2 items-center"
						>
							<Text className="text-[13px] font-semibold text-[#555f73]">
								Browse all live rooms instead
							</Text>
						</TouchableOpacity>
					</View>
				)}
			</View>
		</SafeAreaView>
	);
}
