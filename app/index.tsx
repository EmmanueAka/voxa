import React, { useEffect, useRef } from "react";
import { Animated, Easing, Image, Text, View } from "react-native";
import { icons } from "../constants";

export default function Index() {
	const spinAnim = useRef(new Animated.Value(0)).current;
	const pulseAnim = useRef(new Animated.Value(1)).current;
	const waveBars = useRef([
		new Animated.Value(0.35),
		new Animated.Value(0.85),
		new Animated.Value(0.55),
		new Animated.Value(1),
		new Animated.Value(0.45),
	]).current;

	useEffect(() => {
		// Slow rotation for dashed audio ring
		Animated.loop(
			Animated.timing(spinAnim, {
				toValue: 1,
				duration: 18000,
				easing: Easing.linear,
				useNativeDriver: true,
			})
		).start();

		// Soft breathing halo behind logo
		Animated.loop(
			Animated.sequence([
				Animated.timing(pulseAnim, {
					toValue: 1.14,
					duration: 1600,
					easing: Easing.inOut(Easing.ease),
					useNativeDriver: true,
				}),
				Animated.timing(pulseAnim, {
					toValue: 1,
					duration: 1600,
					easing: Easing.inOut(Easing.ease),
					useNativeDriver: true,
				}),
			])
		).start();

		// Animated voice equalizer bars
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
	}, []);

	const spin = spinAnim.interpolate({
		inputRange:[0, 1],
		outputRange: ["0deg", "360deg"],
	});

	return (
		<View className="flex-1 bg-[#effcf9] items-center justify-center px-6">
			{/* Ambient Halo + Rotating Ring + Logo */}
			<View className="relative items-center justify-center w-40 h-40">
				<Animated.View
					style={{ transform: [{ scale: pulseAnim }] }}
					className="absolute w-40 h-40 rounded-full bg-[#f46b5b]/15"
				/>
				<Animated.View
					style={{ transform: [{ scale: pulseAnim }] }}
					className="absolute w-32 h-32 rounded-full bg-[#1A2436]/10"
				/>
				<Animated.View
					style={{ transform: [{ rotate: spin }] }}
					className="absolute w-32 h-32 rounded-full border-2 border-dashed border-[#1A2436]/30"
				/>

				<View className="w-24 h-24 rounded-2xl overflow-hidden bg-[#1A2436] items-center justify-center shadow-lg">
					<Image
						source={icons.icon}
						className="w-full h-full"
						resizeMode="cover"
					/>
				</View>
			</View>

			{/* Brand Title */}
			<Text className="mt-5 text-[24px] font-bold text-[#1A2436] tracking-tight">
				Voxa
			</Text>
			<Text className="text-[12px] font-medium text-[#58413e] mt-0.5">
				Preparing your audio sanctuary...
			</Text>

			{/* Animated Voice Waveform Bars */}
			<View className="mt-6 flex-row items-center justify-center gap-1.5 h-6 px-4 py-1.5 rounded-full bg-[#e3f1ed]">
				{waveBars.map((barAnim, idx) => (
					<Animated.View
						key={idx}
						style={{ transform: [{ scaleY: barAnim }] }}
						className={`w-1.5 h-4 rounded-full ${
							idx === 2 ? "bg-[#f46b5b]" : "bg-[#1A2436]"
						}`}
					/>
				))}
			</View>
		</View>
	);
}
