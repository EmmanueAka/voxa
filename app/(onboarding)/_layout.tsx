import {View, Text} from 'react-native'
import React from 'react'
import {Stack} from "expo-router";

const _Layout = () => {
	return (
		<Stack>
			<Stack.Screen name='welcome' options={{ headerShown: false}}/>
			<Stack.Screen name='send-verification' options={{ headerShown: false}}/>
			<Stack.Screen name='verification-code' options={{ headerShown: false}}/>
			<Stack.Screen name='profile-setup' options={{ headerShown: false}}/>
		</Stack>
	)
}
export default _Layout
