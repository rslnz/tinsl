import { createContext } from "react";
import type { coordinateSpace, Unit } from "./coordinates.js";

type Coordinates = ReturnType<typeof coordinateSpace> & {
  setUnit?: (unit: Unit) => void;
};

export const CoordinateContext = createContext<Coordinates | null>(null);
