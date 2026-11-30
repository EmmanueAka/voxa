import {View, Text, TouchableOpacity, ActivityIndicator} from 'react-native'
import React from 'react'
import {Ionicons} from "@expo/vector-icons";
import {CustomButtonsProps} from "../types";
import cn from 'clsx'

const getBackgroundColor = (title:string)=> {
		switch (title.toLowerCase()) {
			case "get started": return  'bg-[#0d5c3a]';
			case "send verification code" : return 'bg-secondary';
			case "verify & continue": return 'bg-[#0d5c3a]';
			case 'complete & enter sanctuary': return 'bg-[#0d5c3a]';
		}
}
const CustomButtons = ({onPress, style, title="Click Me", textStyle, isLoading} : CustomButtonsProps) => {
	const bgColor = getBackgroundColor(title)
	const getIcon = () => {
		return <Ionicons name='arrow-forward' color='white' size={24} />
	}
	return (
			<TouchableOpacity
				onPress={onPress}
				disabled={isLoading}
				activeOpacity={0.85}
				className={cn(bgColor, "w-full py-4 px-6 rounded-full  flex-row items-center justify-center gap-2 shadow-md", style)}
			>
				<View className='flex-center flex-row'>
					{isLoading ? (
						<View className='flex-row justify-center items-center'>
							<ActivityIndicator color='white' size='large'/>
							<Text className='text-white'>Loading...</Text>
						</View>
					):(
						<View className='flex-row justify-center items-center w-full gap-2'>
							<Text className={cn(textStyle, 'text-center font-bold text-white')}>
								{title}{' '}
							</Text>
							{getIcon()}
						</View>
					)}
				</View>
			</TouchableOpacity>
	)
}
export default CustomButtons
