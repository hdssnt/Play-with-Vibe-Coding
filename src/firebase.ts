import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCtyfD7g4LI5KkkDGt1HvjgpW0tum9Q8uU',
  authDomain: 'kitten-chase.firebaseapp.com',
  projectId: 'kitten-chase',
  storageBucket: 'kitten-chase.firebasestorage.app',
  messagingSenderId: '1008058771834',
  appId: '1:1008058771834:web:397d5638e0af071aa24ec3',
  measurementId: 'G-T5Y2SSFYBY',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
