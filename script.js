// --- 1. Firebase & Global Configurations ---
const firebaseConfig = { 
    databaseURL: "https://omegle-clone-dummy-default-rtdb.firebaseio.com/" 
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let myId, localStream, currentCall, dataConn;
let myGender = 'male'; // Default
const peer = new Peer();

// --- 2. Startup Logic ---
function setGender(gender, element) {
    myGender = gender;
    document.querySelectorAll('.g-option').forEach(btn => btn.classList.remove('active'));
    element.classList.add('active');
}

function initiateApp() {
    const isAdult = document.getElementById('age-confirm').checked;
    const agreedTerms = document.getElementById('terms-confirm').checked;

    if (!isAdult || !agreedTerms) {
        alert("Please confirm you are 18+ and agree to the terms.");
        return;
    }

    // Hide Modal
    document.getElementById('setup-modal').classList.add('hidden');
    document.getElementById('next-peer-btn').disabled = false;

    // Get Media
    navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        .then(stream => {
            localStream = stream;
            document.getElementById("local-video").srcObject = stream;
        })
        .catch(err => {
            alert("Camera and Microphone access is required to use this site.");
            console.error(err);
        });
}

// --- 3. UI Helper Functions ---
function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

function appendMessage(text, type) {
    const container = document.getElementById("message-container");
    const msgDiv = document.createElement("div");
    msgDiv.className = type === 'me' ? 'msg me' : (type === 'system' ? 'system-msg' : 'msg them');
    
    // Applying CSS classes from our style
    if(type !== 'system') {
        msgDiv.style.background = type === 'me' ? 'var(--primary)' : '#333';
        msgDiv.style.color = type === 'me' ? '#000' : '#fff';
        msgDiv.style.padding = '10px 15px';
        msgDiv.style.borderRadius = '15px';
        msgDiv.style.maxWidth = '80%';
        msgDiv.style.alignSelf = type === 'me' ? 'flex-end' : 'flex-start';
        msgDiv.style.fontSize = '14px';
    }
    
    msgDiv.innerText = text;
    container.appendChild(msgDiv);
    container.scrollTop = container.scrollHeight;
}

// --- 4. PeerJS & Connection Logic ---
peer.on('open', id => {
    myId = id;
    console.log("My Peer ID:", id);
});

peer.on('call', call => {
    currentCall = call;
    call.answer(localStream);
    call.on('stream', remoteStream => {
        document.getElementById("remote-video").srcObject = remoteStream;
    });
});

peer.on('connection', conn => {
    dataConn = conn;
    setupChatSystem();
});

// --- 5. Smart Matchmaking (The Core Feature) ---
document.getElementById("next-peer-btn").onclick = findMatch;

function findMatch() {
    terminateSession(); // Reset previous
    appendMessage("Searching for a partner...", "system");

    const targetGender = (myGender === 'male' ? 'female' : 'male');
    let fallbackTriggered = false;

    // Try finding opposite gender first
    let fallbackTimer = setTimeout(() => {
        fallbackTriggered = true;
        searchLobby('any'); // 5 Seconds passed? Search anyone!
    }, 5000);

    searchLobby(targetGender, fallbackTimer);
}

function searchLobby(genderType, timerToClear) {
    const path = genderType === 'any' ? 'waiting_any' : 'waiting_' + genderType;
    
    db.ref(path).once('value', snapshot => {
        let found = false;
        snapshot.forEach(child => {
            if (child.val() !== myId) {
                if (timerToClear) clearTimeout(timerToClear);
                
                // Connect
                const call = peer.call(child.val(), localStream);
                dataConn = peer.connect(child.val());
                
                call.on('stream', remoteStream => {
                    document.getElementById("remote-video").srcObject = remoteStream;
                });

                setupChatSystem();
                db.ref(path + '/' + child.key).remove(); // Remove found user from list
                found = true;
                return true; // Break loop
            }
        });

        if (!found && (genderType === 'any' || genderType === 'female' || genderType === 'male')) {
            // Put myself in the waiting lists
            if (genderType === 'any' || genderType === targetGender) {
                db.ref('waiting_' + myGender).push(myId);
                db.ref('waiting_any').push(myId);
            }
        }
    });
}

function setupChatSystem() {
    appendMessage("Connected with a stranger!", "system");
    dataConn.on('data', data => {
        if (data.type === 'reaction') {
            animateReaction(data.val);
        } else {
            appendMessage(data, 'them');
        }
    });
}

function terminateSession() {
    if (currentCall) currentCall.close();
    if (dataConn) dataConn.close();
    document.getElementById("remote-video").srcObject = null;
    document.getElementById("message-container").innerHTML = "";
}

// --- 6. Interaction Features ---
function sendMessage() {
    const input = document.getElementById("chat-input");
    if (input.value && dataConn) {
        dataConn.send(input.value);
        appendMessage(input.value, 'me');
        input.value = "";
    }
}

document.getElementById("send-btn").onclick = sendMessage;
document.getElementById("chat-input").onkeypress = (e) => { if(e.key === 'Enter') sendMessage(); };

// Reactions
function triggerReaction(emoji) {
    if (dataConn) {
        dataConn.send({ type: 'reaction', val: emoji });
        animateReaction(emoji);
    }
}

function animateReaction(emoji) {
    const container = document.getElementById("reaction-container");
    const el = document.createElement("div");
    el.className = "floating-emoji";
    el.innerText = emoji;
    
    // Random horizontal position for realism
    el.style.left = (Math.random() * 80 + 10) + "%";
    
    container.appendChild(el);
    setTimeout(() => el.remove(), 2000);
}

function handleReport() {
    alert("Stranger reported. Finding someone else...");
    findMatch();
}

// Online Counter (Fake + Real mix for social proof)
db.ref('user_count').on('value', s => {
    const count = (s.val() || 0) + 127; // Adding 127 for a busy look
    document.getElementById('user-count').innerText = count;
});
// সেটিংস মোডাল ওপেন করা এবং ডিভাইস লিস্ট লোড করা
async function openSettings() {
    openModal('settings-modal');
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoSelect = document.getElementById('video-source');
    const audioSelect = document.getElementById('audio-source');
    
    videoSelect.innerHTML = '';
    audioSelect.innerHTML = '';

    devices.forEach(device => {
        const option = document.createElement('option');
        option.value = device.deviceId;
        if (device.kind === 'videoinput') {
            option.text = device.label || `Camera ${videoSelect.length + 1}`;
            videoSelect.appendChild(option);
        } else if (device.kind === 'audioinput') {
            option.text = device.label || `Microphone ${audioSelect.length + 1}`;
            audioSelect.appendChild(option);
        }
    });
}

