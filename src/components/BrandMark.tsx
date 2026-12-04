import { Image } from "react-native";
import { useTheme } from "../theme";

const lightMark = require("../../assets/favicon.png");
const darkMark = require("../../assets/brand-dark.png");

export function BrandMark({ size, appearance }: { size: number; appearance?: "light" | "dark" }) {
  const { dark } = useTheme();
  const useDarkMark = appearance === undefined ? dark : appearance === "dark";
  return <Image source={useDarkMark ? darkMark : lightMark} accessible={false} style={{ width: size, height: size }} />;
}
