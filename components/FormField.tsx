import React, { useState } from 'react';
import {
	View,
	Text,
	TextInput,
	TouchableOpacity,
	Modal,
	FlatList,
} from 'react-native';
import CountryFlag from 'react-native-country-flag';
import {Ionicons} from "@expo/vector-icons";
import {CountryCode} from "../constants/countryCode";
import {CustomInputProps} from "../types";



const FormField = ({
	                   title,
	                   placeholder,
	                   value,
	                   handleChangeText,
	                   otherStyles = '',
	                   secureTextEntry,
	                   isPhone,
	                   countryCode = '+234',
	                   onCountryCodeChange,
                   }: CustomInputProps) => {
	const [showPassword, setShowPassword] = useState(false);
	const [modalVisible, setModalVisible] = useState(false);
	const [searchQuery, setSearchQuery] = useState('');

	// Find matching country object for the flag display
	const activeCountry =
		CountryCode.find((c) => c.code === countryCode) ||
		CountryCode.find((c) => c.code === '+234') ||
		CountryCode[0];

	const filteredCountries = CountryCode.filter(
		(item) =>
			item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
			item.code.includes(searchQuery)
	);


	const isPasswordField = title === 'Password' || secureTextEntry;

	return (
		<View className={`w-full ${otherStyles}`}>
			{title ? (
				<Text className="text-[13px] font-medium text-[#404942] mb-2">
					{title}
				</Text>
			) : null}

			<View className="flex-row items-center bg-white border border-[#d8e5e2] rounded-xl px-2 h-14 shadow-sm">
				{isPhone && (
					<>
						<TouchableOpacity
							onPress={() => setModalVisible(true)}
							activeOpacity={0.75}
							className="flex-row items-center gap-2 px-2.5 py-2 rounded-lg bg-[#e9f7f3] mr-2"
						>
							<CountryFlag isoCode={activeCountry.iso} size={16} />
							<Text className="text-[14px] font-semibold text-[#121e1c]">
								{activeCountry.code}
							</Text>
						</TouchableOpacity>

						{/* Bottom-Sheet Country Picker Modal */}
						<Modal
							visible={modalVisible}
							transparent
							animationType="slide"
							onRequestClose={() => setModalVisible(false)}
						>
							<View className="flex-1 justify-end bg-black/40">
								<View className="bg-[#effcf9] rounded-t-3xl p-5 h-[65%]">
									<View className="flex-row items-center justify-between mb-3">
										<Text className="text-[18px] font-semibold text-[#121e1c]">
											Select Country Code
										</Text>
										<TouchableOpacity
											onPress={() => setModalVisible(false)}
											className="w-8 h-8 rounded-full bg-[#e3f1ed] items-center justify-center"
										>
											<Ionicons name='close' size={16} />
										</TouchableOpacity>
									</View>

									{/* Search Input */}
									<View className="flex-row items-center bg-white border border-[#d8e5e2] rounded-xl px-3 h-11 mb-3">
										<TextInput
											value={searchQuery}
											onChangeText={setSearchQuery}
											placeholder="Search country or code..."
											placeholderTextColor="#bfc9c0"
											className="flex-1 ml-2 text-[14px] text-[#121e1c]"
										/>
									</View>

									<FlatList
										data={filteredCountries}
										keyExtractor={(item) => item.id.toString()}
										showsVerticalScrollIndicator={false}
										keyboardShouldPersistTaps="handled"
										renderItem={({ item }) => (
											<TouchableOpacity
												onPress={() => {
													onCountryCodeChange?.(item.code);
													setModalVisible(false);
													setSearchQuery('');
												}}
												className="py-3.5 px-3.5 mb-1.5 rounded-xl bg-white flex-row justify-between items-center"
											>
												<View className="flex-row items-center gap-3">
													<CountryFlag isoCode={item.iso} size={18} />
													<Text className="text-[15px] text-[#121e1c] font-medium">
														{item.name}
													</Text>
												</View>
												<Text className="text-[14px] text-[#004328] font-bold">
													{item.code}
												</Text>
											</TouchableOpacity>
										)}
									/>
								</View>
							</View>
						</Modal>
					</>
				)}

				<TextInput
					className="flex-1 text-[#121e1c] text-[16px] px-2 font-semibold"
					value={value}
					placeholder={placeholder}
					placeholderTextColor="#bfc9c0"
					onChangeText={handleChangeText}
					secureTextEntry={isPasswordField && !showPassword}
					keyboardType={isPhone ? 'phone-pad' : 'default'}
					autoCapitalize="none"
				/>


				{isPasswordField && (
					<TouchableOpacity
						onPress={() => setShowPassword(!showPassword)}
						className="px-2"
					>
					</TouchableOpacity>
				)}
			</View>
		</View>
	);
};

export default FormField;
