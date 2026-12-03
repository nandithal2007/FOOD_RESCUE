import { useContext } from "react";
import { FoodRescueContext } from "./FoodRescueContext";

export const useFoodRescue = () => {
  const context = useContext(FoodRescueContext);
  if (!context) {
    throw new Error("useFoodRescue must be used within FoodRescueProvider.");
  }
  return context;
};
