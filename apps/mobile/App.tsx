import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import HomeScreen from "./src/screens/HomeScreen";
import EditorScreen from "./src/screens/EditorScreen";
import ResultScreen from "./src/screens/ResultScreen";
import ModelScreen, { ModelParams } from "./src/screens/ModelScreen";
import { BaseTemplate, BuildResult } from "./src/types";

type RootStackParamList = {
  Home: undefined;
  Editor: { template: BaseTemplate };
  Result: BuildResult;
  Model: ModelParams | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerShown: true,
        }}
      >
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Editor"
          component={EditorScreen}
          options={{ title: "Configure" }}
        />
        <Stack.Screen
          name="Result"
          component={ResultScreen}
          options={{ title: "Build Plan" }}
        />
        <Stack.Screen
          name="Model"
          component={ModelScreen}
          options={{ title: "3D Build Plan" }}
        />
      </Stack.Navigator>
      <StatusBar style="auto" />
    </NavigationContainer>
  );
}
