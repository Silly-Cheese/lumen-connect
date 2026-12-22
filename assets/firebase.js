import {initializeApp} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import {getAuth,signInWithEmailAndPassword,signOut,onAuthStateChanged,sendPasswordResetEmail,sendEmailVerification,browserSessionPersistence,setPersistence} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {getFirestore,doc,getDoc,getDocs,collection,query,where,onSnapshot,limit,addDoc,setDoc,updateDoc,deleteDoc,serverTimestamp,orderBy,startAfter,runTransaction} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
const config={apiKey:"AIzaSyBlfaeut5rMgvZfUZ20h5VxArFetPJIaNA",authDomain:"lumen-connect-fffb6.firebaseapp.com",projectId:"lumen-connect-fffb6",messagingSenderId:"136942343764",appId:"1:136942343764:web:73de04b71acc1d76ef3fc1"};
const app=initializeApp(config),auth=getAuth(app),db=getFirestore(app);
export {auth,db,signInWithEmailAndPassword,signOut,onAuthStateChanged,sendPasswordResetEmail,sendEmailVerification,browserSessionPersistence,setPersistence,doc,getDoc,getDocs,collection,query,where,onSnapshot,limit,addDoc,setDoc,updateDoc,deleteDoc,serverTimestamp,orderBy,startAfter,runTransaction};
