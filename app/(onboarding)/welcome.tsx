import React, { useEffect, useRef, useState } from 'react';
import {
	View,
	Text,
	SafeAreaView,
	ScrollView,
	Image,
	TouchableOpacity,
	Animated,
	Easing,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { icons } from '../../constants';
import CustomButtons from '../../components/CustomButtons';
import { router } from 'expo-router';
import {
	completeUserProfile,
	getUserSession,
	markUserVerified,
} from '../../db/sqlite';
import { API_BASE_URL } from '../../services/authApi';

const Welcome = () => {
	const [checkingSession, setCheckingSession] = useState(false);

	// 1. Continuous Ambient Animations
	const spinAnim = useRef(new Animated.Value(0)).current;
	const pulseAnim = useRef(new Animated.Value(1)).current;
	const liveDotAnim = useRef(new Animated.Value(1)).current;

	// 2. Waveform Bar Animations (5 bars)
	const waveBars = useRef([
		new Animated.Value(0.4),
		new Animated.Value(0.9),
		new Animated.Value(0.6),
		new Animated.Value(1),
		new Animated.Value(0.5),
	]).current;

	// 3. Staggered Entrance Animations (Header, 3 Cards, Waveform/CTA)
	const fadeAnims = useRef([
		new Animated.Value(0),
		new Animated.Value(0),
		new Animated.Value(0),
		new Animated.Value(0),
		new Animated.Value(0),
	]).current;

	const slideAnims = useRef([
		new Animated.Value(16),
		new Animated.Value(16),
		new Animated.Value(16),
		new Animated.Value(16),
		new Animated.Value(16),
	]).current;

	useEffect(() => {
		// Slow 24-second rotation for dashed audio ring
		Animated.loop(
			Animated.timing(spinAnim, {
				toValue: 1,
				duration: 24000,
				easing: Easing.circle,
				useNativeDriver: true,
			})
		).start();

		// Soft breathing halo behind logo
		Animated.loop(
			Animated.sequence([
				Animated.timing(pulseAnim, {
					toValue: 1.12,
					duration: 2200,
					easing: Easing.inOut(Easing.ease),
					useNativeDriver: true,
				}),
				Animated.timing(pulseAnim, {
					toValue: 1,
					duration: 2200,
					easing: Easing.inOut(Easing.ease),
					useNativeDriver: true,
				}),
			])
		).start();

		// Blinking "Live" dot
		Animated.loop(
			Animated.sequence([
				Animated.timing(liveDotAnim, {
					toValue: 0.25,
					duration: 800,
					useNativeDriver: true,
				}),
				Animated.timing(liveDotAnim, {
					toValue: 1,
					duration: 800,
					useNativeDriver: true,
				}),
			])
		).start();

		// Dancing equalizer bars
		const durations = [700, 900, 800, 1000, 850];
		waveBars.forEach((bar, index) => {
			Animated.loop(
				Animated.sequence([
					Animated.timing(bar, {
						toValue: 1,
						duration: durations[index],
						easing: Easing.inOut(Easing.ease),
						useNativeDriver: true,
					}),
					Animated.timing(bar, {
						toValue: 0.25,
						duration: durations[index],
						easing: Easing.inOut(Easing.ease),
						useNativeDriver: true,
					}),
				])
			).start();
		});

		// Staggered entrance for content sections
		const entranceAnimations = fadeAnims.map((fade, i) =>
			Animated.parallel([
				Animated.timing(fade, {
					toValue: 1,
					duration: 500,
					easing: Easing.out(Easing.cubic),
					useNativeDriver: true,
				}),
				Animated.timing(slideAnims[i], {
					toValue: 0,
					duration: 500,
					easing: Easing.out(Easing.cubic),
					useNativeDriver: true,
				}),
			])
		);

		Animated.stagger(110, entranceAnimations).start();
	}, []);

	const handleGetStarted = async () => {
		if (checkingSession) return;
		setCheckingSession(true);

		try {
			const session = getUserSession();
			const storedToken = await SecureStore.getItemAsync('voxa_auth_token');
			const token = storedToken || session?.auth_token;

			if (session?.phone_number && token) {
				// 1. Try restoring latest profile from FastAPI backend
				try {
					const res = await fetch(`${API_BASE_URL}/auth/restore-session`, {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({
							phone_number: session.phone_number,
							auth_token: token,
						}),
					});

					if (res.ok) {
						const data = await res.json();
						markUserVerified(token);

						if (data.display_name) {
							completeUserProfile(
								data.display_name,
								undefined,
								data.low_bandwidth ?? true,
								data.joined_circles ?? []
							);
							router.replace('/(tabs)/home');
							return;
						}
					}
				} catch {
					// Offline fallback: use existing local SQLite profile if verified
					if (session.is_verified === 1 && session.display_name) {
						router.replace('/(tabs)/home');
						return;
					}
				}
			}

			// 2. No active session found -> proceed to phone verification
			router.push('/(onboarding)/send-verification');
		} finally {
			setCheckingSession(false);
		}
	};

	const spin = spinAnim.interpolate({
		inputRange: [0, 1],
		outputRange: ['0deg', '360deg'],
	});

	const getEntranceStyle = (index: number) => ({
		opacity: fadeAnims[index],
		transform: [{ translateY: slideAnims[index] }],
	});
	return (
		<SafeAreaView className="flex-1 bg-[#effcf9]">
			<ScrollView
				contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }}
				showsVerticalScrollIndicator={false}
				className="px-5"
			>
				{/* Top Ambient Aura & Official Logo */}
				<View className="items-center justify-center pt-6 pb-2">
					<View className="relative items-center justify-center w-36 h-36">
						{/* Breathing Soft Ambient Glow Rings */}
						<Animated.View
							style={{ transform: [{ scale: pulseAnim }] }}
							className="absolute w-36 h-36 rounded-full bg-[#fed269]/25"
						/>
						<Animated.View
							style={{ transform: [{ scale: pulseAnim }] }}
							className="absolute w-32 h-32 rounded-full bg-[#0d5c3a]/10"
						/>

						{/* Rotating Dashed Audio Ring */}
						<Animated.View
							style={{ transform: [{ rotate: spin }] }}
							className="absolute w-32 h-32 rounded-full border-2 border-dashed border-[#004328]/35"
						/>

						{/* Stationary Logo Container */}
						<View className="w-24 h-24 rounded-2xl overflow-hidden bg-[#273331] items-center justify-center shadow-lg">
							<Image
								source={icons.icon}
								className="w-full h-full"
								resizeMode="cover"
							/>
						</View>
					</View>

					{/* Live Audio Badge */}
					<View className="mt-3 flex-row items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ddebe8]">
						<Animated.View
							style={{ opacity: liveDotAnim }}
							className="w-2 h-2 rounded-full bg-[#775a00]"
						/>
						<Text className="text-[11px] font-semibold text-[#004328] uppercase tracking-wider">
							Voxa Sanctuary Live
						</Text>
					</View>
				</View>

				{/* Header & Subtitle (Animated Section 0) */}
				<Animated.View
					style={getEntranceStyle(0)}
					className="items-center mt-2 mb-6 px-2"
				>
					<Text className="text-[28px] leading-[36px] font-medium text-[#121e1c] text-center tracking-tight">
						Voices Connected in{' '}
						<Text className="italic text-[#0d5c3a]">Real-Time</Text>
					</Text>
					<Text className="text-[14px] leading-[22px] text-[#404942] text-center mt-2 max-w-xs">
						Intimate voice fellowship, daily communion, and community audio
						sanctuaries with zero lag.
					</Text>
				</Animated.View>

				{/* Value Proposition Cards (Animated Sections 1, 2, 3) */}
				<View className="gap-3">
					{/* Card 1: Voice Sanctuary */}
					<Animated.View
						style={getEntranceStyle(1)}
						className="flex-row items-start gap-3.5 p-4 rounded-2xl bg-white shadow-sm border border-[#d8e5e2]/50"
					>
						<View className="w-10 h-10 rounded-xl bg-[#0d5c3a]/10 items-center justify-center mt-0.5">
							<MaterialIcons name="graphic-eq" size={22} color="#0d5c3a" />
						</View>
						<View className="flex-1">
							<View className="flex-row items-center justify-between">
								<Text className="text-[16px] font-semibold text-[#121e1c]">
									Voice Sanctuary
								</Text>
								<View className="bg-[#e3f1ed] px-2.5 py-0.5 rounded-full">
									<Text className="text-[11px] font-semibold text-[#0d5c3a]">
										Sub-30ms
									</Text>
								</View>
							</View>
							<Text className="text-[12px] leading-[18px] text-[#404942] mt-1">
								Pristine, acoustic audio streaming optimized for prayers,
								collective silence, and heart-to-heart dialogue.
							</Text>
						</View>
					</Animated.View>

					{/* Card 2: Ultra Low-Bandwidth */}
					<Animated.View
						style={getEntranceStyle(2)}
						className="flex-row items-start gap-3.5 p-4 rounded-2xl bg-white shadow-sm border border-[#d8e5e2]/50"
					>
						<View className="w-10 h-10 rounded-xl bg-[#fed269]/30 items-center justify-center mt-0.5">
							<MaterialIcons name="cell-tower" size={22} color="#775a00" />
						</View>
						<View className="flex-1">
							<View className="flex-row items-center justify-between">
								<Text className="text-[16px] font-semibold text-[#121e1c]">
									Ultra Low-Bandwidth
								</Text>
								<View className="bg-[#fed269]/40 px-2.5 py-0.5 rounded-full">
									<Text className="text-[11px] font-semibold text-[#765900]">
										Data-Saver
									</Text>
								</View>
							</View>
							<Text className="text-[12px] leading-[18px] text-[#404942] mt-1">
								Runs fluidly across 2G, 3G, and remote edge networks without
								stutter, drops, or packet degradation.
							</Text>
						</View>
					</Animated.View>

					{/* Card 3: Community & Circles */}
					<Animated.View
						style={getEntranceStyle(3)}
						className="flex-row items-start gap-3.5 p-4 rounded-2xl bg-white shadow-sm border border-[#d8e5e2]/50"
					>
						<View className="w-10 h-10 rounded-xl bg-[#385649]/15 items-center justify-center mt-0.5">
							<MaterialIcons name="groups" size={22} color="#213f33" />
						</View>
						<View className="flex-1">
							<View className="flex-row items-center justify-between">
								<Text className="text-[16px] font-semibold text-[#121e1c]">
									Community & Circles
								</Text>
								<View className="bg-[#c8ead9] px-2.5 py-0.5 rounded-full">
									<Text className="text-[11px] font-semibold text-[#213f33]">
										Global
									</Text>
								</View>
							</View>
							<Text className="text-[12px] leading-[18px] text-[#404942] mt-1">
								Discover prayer circles, acoustic vigils, and faithful mentors
								in safe, moderated public or private spaces.
							</Text>
						</View>
					</Animated.View>
				</View>

				{/* Bottom Section: Waveform + CTA (Animated Section 4) */}
				<Animated.View style={getEntranceStyle(4)}>
					{/* Realtime Acoustic Waveform Teaser */}
					<View className="mt-5 p-3.5 rounded-xl bg-[#e3f1ed] flex-row items-center justify-between">
						<View className="flex-row items-center gap-2">
							<Ionicons name="mic" size={16} color="#0d5c3a" />
							<Text className="text-[12px] font-medium text-[#404942]">
								Live Rooms Listening
							</Text>
						</View>

						{/* Animated Dancing Waveform Bars */}
						<View className="flex-row items-center gap-1 h-4">
							{waveBars.map((barAnim, idx) => (
								<Animated.View
									key={idx}
									style={{
										transform: [{ scaleY: barAnim }],
									}}
									className={`w-1 h-4 rounded-full ${
										idx % 2 === 0 ? 'bg-[#0d5c3a]' : 'bg-[#775a00]'
									}`}
								/>
							))}
						</View>

						<Text className="text-[11px] font-bold text-[#004328]">
							1,480 Active
						</Text>
					</View>

					{/* Bottom Interactive CTA Section */}
					<View className="mt-6 items-center gap-3">
						<CustomButtons
							onPress={handleGetStarted}
							title={checkingSession ? 'Checking Account...' : 'Get Started'}
						/>

						{/* Sign In Link */}
						<View className="flex-row items-center gap-1.5 py-1">
							<Text className="text-[14px] text-[#404942]">
								Already have an account?
							</Text>
							<TouchableOpacity
								onPress={handleGetStarted}
								activeOpacity={0.7}
							>
								<Text className="text-[14px] font-semibold text-[#004328]">
									Sign in
								</Text>
							</TouchableOpacity>
						</View>

						{/* Security & Encryption Badge */}
						<View className="flex-row items-center gap-1.5 mt-1 opacity-80">
							<Ionicons name="lock-closed" size={13} color="#004328" />
							<Text className="text-[11px] font-medium text-[#404942] tracking-wide">
								End-to-End Encrypted Live Sanctuary Audio
							</Text>
						</View>
					</View>
				</Animated.View>
			</ScrollView>
		</SafeAreaView>
	);
};

export default Welcome;
