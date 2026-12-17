import React, { useState, useEffect, useRef } from 'react';
import {
	View,
	Text,
	TouchableOpacity,
	ScrollView,
	Alert,
	ActivityIndicator,
	Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import {
	clearUserSession,
	completeUserProfile,
	markUserVerified,
} from '../../db/sqlite';
import {
	checkVerificationStatus,
	requestVerification,
	verifySixDigitCode,
} from '../../services/authApi';

const KEYPAD_KEYS = [
	{ digit: '1', letters: ' ' },
	{ digit: '2', letters: 'ABC' },
	{ digit: '3', letters: 'DEF' },
	{ digit: '4', letters: 'GHI' },
	{ digit: '5', letters: 'JKL' },
	{ digit: '6', letters: 'MNO' },
	{ digit: '7', letters: 'PQRS' },
	{ digit: '8', letters: 'TUV' },
	{ digit: '9', letters: 'WXYZ' },
	{ digit: 'waveform', letters: '' },
	{ digit: '0', letters: '+' },
	{ digit: 'backspace', letters: '' },
];

const VerificationCode = () => {
	const { phone, channel, whatsappCode, whatsappUrl } = useLocalSearchParams<{
		phone: string;
		channel: 'sms' | 'whatsapp';
		whatsappCode?: string;
		whatsappUrl?: string;
	}>();

	const [activeChannel, setActiveChannel] = useState<'sms' | 'whatsapp'>(
		channel || 'sms'
	);
	const [activeWhatsappCode, setActiveWhatsappCode] = useState(
		whatsappCode || ''
	);
	const [activeWhatsappUrl, setActiveWhatsappUrl] = useState(whatsappUrl || '');
	const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
	const [loading, setLoading] = useState(false);
	const [secondsLeft, setSecondsLeft] = useState(45);
	const isCompletingRef = useRef(false);

	const activeIndex = digits.findIndex((d) => d === '');

	// 45-second countdown timer for Resend OTP
	useEffect(() => {
		if (secondsLeft <= 0) return;
		const timer = setInterval(() => {
			setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
		}, 1000);
		return () => clearInterval(timer);
	}, [secondsLeft]);

	// Poll backend every 3s if verifying via WhatsApp
	useEffect(() => {
		if (activeChannel !== 'whatsapp' || !phone) return;

		const interval = setInterval(async () => {
			if (isCompletingRef.current) return;
			try {
				const data = await checkVerificationStatus(phone);
				if (data.verified && data.auth_token) {
					clearInterval(interval);
					await completeVerification({ ...data, auth_token: data.auth_token });
				}
			} catch {
				// Keep polling silently
			}
		}, 3000);

		return () => clearInterval(interval);
	}, [activeChannel, phone]);

	const completeVerification = async (data: {
		auth_token: string;
		display_name?: string | null;
		avatar_url?: string | null;
		low_bandwidth?: boolean;
		joined_circles?: string[];
	}) => {
		if (isCompletingRef.current) return;
		isCompletingRef.current = true;

		try {
			await SecureStore.setItemAsync('voxa_auth_token', data.auth_token);
			markUserVerified(data.auth_token, {
				display_name: data.display_name,
				avatar_url: data.avatar_url,
				low_bandwidth: data.low_bandwidth,
				joined_circles: data.joined_circles,
			});

			const existingName = (data.display_name || '').trim();
			if (existingName.length > 0) {
				// Returning user: restore existing profile and skip profile-setup
				completeUserProfile(
					existingName,
					data.avatar_url ?? undefined,
					data.low_bandwidth ?? true,
					data.joined_circles ?? []
				);
				router.replace('/(tabs)/home');
			} else {
				// New user: proceed to profile setup
				router.replace('/(onboarding)/profile-setup');
			}
		} catch (err) {
			isCompletingRef.current = false;
			throw err;
		}
	};

	const handleGoBack = async () => {
		await clearUserSession();
		router.replace('/(onboarding)/send-verification');
	};

	const submitCode = async (codeToVerify: string) => {
		if (codeToVerify.length < 6) {
			Alert.alert('Incomplete Code', 'Please enter all 6 digits.');
			return;
		}
		if (loading || isCompletingRef.current) return;

		setLoading(true);
		try {
			const res = await verifySixDigitCode(phone, codeToVerify);
			if (res.verified && res.auth_token) {
				await completeVerification({ ...res, auth_token: res.auth_token });
			}
		} catch (err: any) {
			Alert.alert('Verification Failed', err?.message || 'Invalid code');
		} finally {
			setLoading(false);
		}
	};

	const handleKeypadPress = (key: string) => {
		if (key === 'waveform' || loading) return;

		if (key === 'backspace') {
			const lastFilledIndex = [...digits]
				.map((val, idx) => (val !== '' ? idx : -1))
				.filter((idx) => idx !== -1)
				.pop();

			if (lastFilledIndex !== undefined) {
				const updated = [...digits];
				updated[lastFilledIndex] = '';
				setDigits(updated);
			}
			return;
		}

		if (activeIndex !== -1) {
			const updated = [...digits];
			updated[activeIndex] = key;
			setDigits(updated);

			// Auto-submit once the 6th digit is entered
			if (activeIndex === 5) {
				void submitCode(updated.join(''));
			}
		}
	};

	const handleVerifySubmit = () => {
		void submitCode(digits.join(''));
	};

	const handleResendSms = async () => {
		if (secondsLeft > 0) return;
		try {
			await requestVerification(phone, 'sms');
			setDigits(['', '', '', '', '', '']);
			setSecondsLeft(45);
			Alert.alert('Code Sent', `A new 6-digit code was sent to ${phone}.`);
		} catch {
			Alert.alert('Error', 'Could not resend code right now.');
		}
	};

	const handleSwitchToWhatsApp = async () => {
		setLoading(true);
		try {
			const res = await requestVerification(phone, 'whatsapp');
			setActiveChannel('whatsapp');
			if (res.whatsapp_code) setActiveWhatsappCode(res.whatsapp_code);
			if (res.whatsapp_url) {
				setActiveWhatsappUrl(res.whatsapp_url);
				await Linking.openURL(res.whatsapp_url).catch(() => {});
			}
		} catch (err: any) {
			Alert.alert(
				'WhatsApp Error',
				err?.message || 'Could not start WhatsApp verification.'
			);
		} finally {
			setLoading(false);
		}
	};

	const formattedTimer = `00:${secondsLeft < 10 ? '0' : ''}${secondsLeft}`;
	return (
		<SafeAreaView className="flex-1 bg-[#effcf9]">
			<ScrollView
				contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
				showsVerticalScrollIndicator={false}
				className="px-5"
			>
				{/* Header & Navigation Bar */}
				<View className="flex-row items-center justify-between pt-2 pb-4">
					<TouchableOpacity
						onPress={handleGoBack}
						activeOpacity={0.8}
						className="w-10 h-10 rounded-full items-center justify-center bg-[#e3f1ed]"
					>
						<Ionicons name="arrow-back" size={20} color="#121e1c" />
					</TouchableOpacity>

					<View className="flex-row items-center gap-2 px-3 py-1 rounded-full bg-[#e9f7f3]">
						<View className="w-1.5 h-1.5 rounded-full bg-[#004328]" />
						<Text className="text-[11px] font-semibold tracking-wider text-[#004328]">
							Step 2 of 3
						</Text>
					</View>

					<TouchableOpacity
						onPress={() =>
							Alert.alert(
								'Verification Help',
								'Enter the 6-digit code sent to your mobile number, or tap "Send code via WhatsApp" for instant verification.'
							)
						}
						activeOpacity={0.8}
						className="w-10 h-10 rounded-full items-center justify-center"
					>
						<Ionicons name="help-circle-outline" size={22} color="#404942" />
					</TouchableOpacity>
				</View>

				{/* Stepper Progress Bar */}
				<View className="w-full bg-[#ddebe8] rounded-full h-1.5 mb-5 overflow-hidden">
					<View className="bg-[#f46b5b] h-1.5 rounded-full w-2/3" />
				</View>

				{/* Acoustic Sanctuary Icon Vignette */}
				<View className="items-center justify-center mb-4">
					<View className="w-16 h-16 rounded-2xl bg-[#e9f7f3] items-center justify-center shadow-sm">
						<View className="flex-row items-center justify-center gap-1">
							<View className="w-1 h-3 rounded-full bg-[#bfc9c0]" />
							<View className="w-1 h-5 rounded-full bg-[#1A2436]" />
							<View className="w-3.5 h-7 rounded-full bg-[#f46b5b] items-center justify-center">
								<View className="w-1 h-3.5 rounded-full bg-[#f46b5b]" />
							</View>
							<View className="w-1 h-5 rounded-full bg-[#1A2436]" />
							<View className="w-1 h-3 rounded-full bg-[#bfc9c0]" />
						</View>
					</View>
				</View>

				{/* Headline & Phone Number Pill */}
				<View className="items-center mb-5">
					<Text className="text-[26px] leading-[34px] font-medium text-[#1A2436] text-center mb-1.5">
						{activeChannel === 'whatsapp'
							? 'Confirm via WhatsApp'
							: 'Enter 6-Digit Code'}
					</Text>

					<View className="flex-row items-center justify-center gap-1.5 px-3.5 py-1 rounded-full bg-[#e3f1ed]">
						<Text className="text-[13px] text-[#1A2436]">
							Sent to{' '}
							<Text className="text-[#121e1c] font-semibold">
								{phone || '+234 803 123 4567'}
							</Text>
						</Text>
						<TouchableOpacity
							onPress={handleGoBack}
							activeOpacity={0.75}
							className="p-0.5"
						>
							<Ionicons name="pencil" size={14} color="#004328" />
						</TouchableOpacity>
					</View>
				</View>

				{activeChannel === 'whatsapp' ? (
					/* WhatsApp Waiting Card */
					<View className="bg-[#e3f1ed] rounded-2xl p-6 items-center mb-6">
						<ActivityIndicator size="large" color="#004328" />
						<Text className="text-[15px] font-semibold text-[#121e1c] mt-4 text-center">
							Waiting for WhatsApp message...
						</Text>
						<Text className="text-[13px] text-[#1A2436] text-center mt-1">
							Send "{activeWhatsappCode}" from {phone} to unlock automatically.
						</Text>

						<TouchableOpacity
							onPress={() =>
								activeWhatsappUrl && Linking.openURL(activeWhatsappUrl)
							}
							activeOpacity={0.85}
							className="mt-4 bg-[#1A2436] px-5 py-3 rounded-full flex-row items-center gap-2"
						>
							<Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
							<Text className="text-white font-semibold text-[14px]">
								Re-open WhatsApp
							</Text>
						</TouchableOpacity>

						<TouchableOpacity
							onPress={() => setActiveChannel('sms')}
							className="mt-4"
						>
							<Text className="text-[13px] font-semibold text-[#1A2436] underline">
								Enter 6-digit SMS code instead
							</Text>
						</TouchableOpacity>
					</View>
				) : (
					<>
						{/* 6-Digit OTP Visual Boxes */}
						<View className="flex-row items-center justify-between gap-2 mb-5">
							{digits.map((digit, index) => {
								const isFilled = digit !== '';
								const isCurrent = index === activeIndex;

								return (
									<View
										key={index}
										className={`flex-1 h-14 rounded-xl items-center justify-center shadow-sm ${
											isCurrent
												? 'bg-[#e9f7f3] border border-[#1A2436]/30'
												: 'bg-white'
										}`}
									>
										{isFilled ? (
											<>
												<Text className="text-[22px] font-medium text-[#1A2436]">
													{digit}
												</Text>
												<View className="w-1.5 h-1.5 rounded-full bg-[#004328] mt-1 opacity-70" />
											</>
										) : isCurrent ? (
											<>
												<View className="w-0.5 h-6 bg-[#1A2436] rounded-full" />
												<View className="w-4 h-0.5 rounded-full bg-[#1A2436] absolute bottom-2.5" />
											</>
										) : (
											<View className="w-2 h-2 rounded-full bg-[#bfc9c0] opacity-40" />
										)}
									</View>
								);
							})}
						</View>

						{/* Resend Countdown & WhatsApp Verification Pills */}
						<View className="items-center gap-2.5 mb-5">
							<TouchableOpacity
								onPress={handleResendSms}
								disabled={secondsLeft > 0}
								activeOpacity={0.8}
								className="flex-row items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#ddebe8]"
							>
								{secondsLeft > 0 ? (
									<>
										<Ionicons name="time-outline" size={15} color="#775a00" />
										<Text className="text-[12px] font-medium text-[#1A2436]">
											Resend code in{' '}
											<Text className="text-[#aa352a] font-semibold">
												{formattedTimer}
											</Text>
										</Text>
									</>
								) : (
									<Text className="text-[12px] font-semibold text-[#1A2436] underline">
										Resend OTP Now
									</Text>
								)}
							</TouchableOpacity>

							<TouchableOpacity
								onPress={handleSwitchToWhatsApp}
								disabled={loading}
								activeOpacity={0.85}
								className="flex-row items-center gap-2 px-4 py-2 rounded-full bg-[#e3f1ed]"
							>
								<Ionicons
									name="chatbubble-ellipses-outline"
									size={17}
									color="#004328"
								/>
								<Text className="text-[12px] font-medium text-[#1a2a36]">
									Send code via WhatsApp
								</Text>
							</TouchableOpacity>
						</View>

						{/* Primary CTA Action */}
						<View className="mb-4">
							<TouchableOpacity
								onPress={handleVerifySubmit}
								disabled={loading}
								activeOpacity={0.9}
								className="w-full py-3.5 px-6 rounded-full bg-[#1a2a36] shadow-md flex-row items-center justify-center gap-2"
							>
								{loading ? (
									<ActivityIndicator color="#FFFFFF" />
								) : (
									<>
										<Text className="text-white font-semibold text-[14px]">
											Verify &amp; Continue
										</Text>
										<Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
									</>
								)}
							</TouchableOpacity>
						</View>

						{/* Acoustic Tactile Numeric Keypad */}
						<View className="bg-[#e9f7f3] rounded-2xl p-3 shadow-sm">
							<View className="flex-row flex-wrap justify-between gap-y-2">
								{KEYPAD_KEYS.map((item) => {
									if (item.digit === 'waveform') {
										return (
											<View
												key="waveform"
												className="w-[31.5%] h-12 rounded-xl items-center justify-center"
											>
												<Ionicons
													name="pulse-outline"
													size={20}
													color="#bfc9c0"
												/>
											</View>
										);
									}

									if (item.digit === 'backspace') {
										return (
											<TouchableOpacity
												key="backspace"
												onPress={() => handleKeypadPress('backspace')}
												activeOpacity={0.7}
												className="w-[31.5%] h-12 rounded-xl bg-white items-center justify-center shadow-xs"
											>
												<Ionicons
													name="backspace-outline"
													size={20}
													color="#404942"
												/>
											</TouchableOpacity>
										);
									}

									return (
										<TouchableOpacity
											key={item.digit}
											onPress={() => handleKeypadPress(item.digit)}
											activeOpacity={0.7}
											className="w-[31.5%] h-12 rounded-xl bg-white items-center justify-center shadow-xs"
										>
											<Text className="text-[18px] font-semibold text-[#1A2436] leading-5">
												{item.digit}
											</Text>
											<Text className="text-[9px] font-semibold uppercase tracking-wider text-[#707971] -mt-0.5">
												{item.letters}
											</Text>
										</TouchableOpacity>
									);
								})}
							</View>
						</View>
					</>
				)}

				{/* Soft Security Assurance Footer */}
				<View className="mt-4 flex-row items-center justify-center gap-1.5">
					<Ionicons name="lock-closed" size={13} color="#213f33" />
					<Text className="text-[11px] font-semibold text-[#1A2436]">
						End-to-end encrypted acoustic verification
					</Text>
				</View>
			</ScrollView>
		</SafeAreaView>
	);
};

export default VerificationCode;
