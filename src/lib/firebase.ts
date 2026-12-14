import { initializeApp } from "firebase/app";
import firebaseConfig from "./firebaseConfig.json" with { type: "json" };

export const app = initializeApp(firebaseConfig);