import { initializeApp} from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

// Datos de tu proyecto de Firebase:
const firebaseConfig = {
  apiKey: "AIzaSyAJ_MKFuK7u4RwPvpU2lE3VaK_vn6gJTOQ",
  authDomain: "punto-de-cruz-f8c5c.firebaseapp.com",
  projectId: "punto-de-cruz-f8c5c",
  storageBucket: "punto-de-cruz-f8c5c.firebasestorage.app",
  messagingSenderId: "238819923772",
  appId: "1:238819923772:web:e0bae6f971c010ef143039"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig)

// Inicio de sesión
export const auth = getAuth(app)

// Base de datos en la nube. Con la caché persistente, Firestore guarda una copia en el dispositivo: funciona sin conexión y envía los cambios cuando vuelve la red.
export const nube = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});