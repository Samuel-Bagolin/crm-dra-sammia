
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAEm75sp1AgPhl9bQD0tJlfwVC8z0ruL_8",
  authDomain: "crm-dr-sammia.firebaseapp.com",
  databaseURL: "https://crm-dr-sammia-default-rtdb.firebaseio.com",
  projectId: "crm-dr-sammia",
  storageBucket: "crm-dr-sammia.firebasestorage.app",
  messagingSenderId: "999252258828",
  appId: "1:999252258828:web:b055ac9d9446928917fe29",
  measurementId: "G-2SRLL1TFCQ"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
