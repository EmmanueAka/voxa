/** @type {import('tailwindcss').Config} */
module.exports = {
  // NOTE: Update this to include the paths to all files that contain Nativewind classes.
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: "#f46b5b",
        secondary: "#1a2436",
        tertiary: "#ff9e7d",
        neutral: "#64748b",
        btn: "#4f4800",
        outline: '#7f7383'
      },
      fontFamily: {
        jakarta: ["PlusJakartaSans-VariableFont_wght", "variable"],
        "jarkata-normal": ["PlusJakartaSans-VariableFont_wght"],
        "jarkata-italic":["PlusJakartaSans-Italic-VariableFont_wght"]

      }
    },
  },
  plugins: [],

}