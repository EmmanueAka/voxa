
# Voxa v1.1 Feature Backlog

# Voxa — Low-Bandwidth Live Audio Prayer Sanctuary

**Voxa** is a mobile-first, low-data live audio prayer platform built with **React Native (Expo)** and **FastAPI**. Designed for reliable voice clarity on 2G/3G networks, Voxa enables churches, fellowships, and prayer circles to host moderated or open-mic prayer watches, invite members via WhatsApp deep links, and receive instant push alerts when watches go live.

---

## Core Features

* **Dual-Channel Phone Authentication**:
   * **SMS OTP** powered by **Termii** (`DND` route support for Nigerian & international numbers).
   * **Zero-Cost WhatsApp Verification** via **Meta WhatsApp Cloud API** webhooks (`VOXA-XXXXXX` deep-link handshake).
* **Ultra-Low-Bandwidth WebRTC Audio (LiveKit)**:
   * **Low-Bandwidth Mode (Default)**: 16 kbps Opus voice compression with DTX (Discontinuous Transmission) silence suppression and RED (Redundant Audio Data) packet-loss recovery—ideal for 2G/3G connections.
   * **Standard Mode**: 32 kbps Opus audio for richer worship & background audio.
* **Moderated Prayer Stage & Host Controls**:
   * Raise-hand queue, one-tap **Pass Mic** / **Move to Audience** stage permissions, **Mute All** broadcast for Scripture readings, and live listener counts synced via LiveKit Webhooks.
* **Fellowships, Room Discovery & History**:
   * Join or create custom prayer circles, schedule upcoming prayer watches, search live/scheduled rooms in real time, and review completed prayer watch history.
* **Offline-First Local Persistence**:
   * Uses **Expo SQLite** (`voxa.db`) for instant cached room loading, local activity logs, and profile state, paired with **Expo SecureStore** for Bearer token storage.
* **Push Notifications & WhatsApp Deep Links**:
   * Real-time Expo Push notifications (`prayer-rooms` channel) when a fellowship watch starts or a member requests to join, plus `prayroom://` universal redirect links (`/join/{slug}`).

---

## Tech Stack

### Mobile Client (`/`)
* **Framework**: React Native, Expo SDK, Expo Router (file-based navigation)
* **Styling**: NativeWind (Tailwind CSS for React Native)
* **Real-Time Audio**: `@livekit/react-native`, `livekit-client`
* **Storage & Auth**: `expo-sqlite`, `expo-secure-store`
* **Notifications & Linking**: `expo-notifications`, `expo-device`, `expo-constants`

### Backend API (`/backend`)
* **Framework**: FastAPI (Python), Uvicorn
* **Database & ORM**: SQLModel, SQLAlchemy, PostgreSQL (`psycopg`) / SQLite fallback
* **Real-Time Media Server**: LiveKit Server SDK (`livekit-api`) + LiveKit Webhooks
* **Messaging**: Termii SMS API, Meta WhatsApp Cloud API, Expo Push Service

---

## Project Structure

```text
voxa/
├── app/
│   ├── _layout.tsx                  # Root layout, font loading, session boot & push registration
│   ├── (onboarding)/                # Welcome, SMS/WhatsApp OTP verification & profile setup
│   ├── (tabs)/
│   │   ├── home.tsx                 # Live & scheduled prayer watches + Create Room modal
│   │   ├── circles.tsx              # Fellowship directory, live room search & WhatsApp invites
│   │   └── profile.tsx              # Stage identity, bandwidth toggle & past watch history
│   └── room/
│       └── [id].tsx                 # LiveKit WebRTC prayer stage, hand-raise & host moderation
├── constants/
│   ├── audioConfig.ts               # 16 kbps vs. 32 kbps Opus codec presets
│   └── roomsApi.ts                  # Authenticated API client for rooms, tokens & stage control
├── db/
│   └── sqlite.ts                    # Local SQLite schema, session cache & activity history
├── services/
│   └── authApi.ts                   # Auth, OTP verification, session restore & push token sync
└── backend/
    ├── main.py                      # FastAPI routes, auth middleware & webhooks
    └── models.py                    # SQLModel tables (User, PrayerRoom, OtpSession, ActivityLog)
```

---

## Getting Started

### 1. Backend Setup (FastAPI)

1. Navigate to your backend directory and create a virtual environment:
   ```bash
   python -m venv .venv
   source .venv/bin/activate  # On Windows: .venv\Scripts\activate
   pip install fastapi uvicorn sqlmodel psycopg[binary] httpx python-dotenv livekit-api
   ```

2. Create a `.env` file in the backend root:
   ```env
   DATABASE_URL=postgresql://user:password@host:5432/voxa_db
   LIVEKIT_URL=wss://your-project.livekit.cloud
   LIVEKIT_API_KEY=your_livekit_api_key
   LIVEKIT_API_SECRET=your_livekit_api_secret
   TERMII_API_KEY=your_termii_api_key
   TERMII_SENDER_ID=Voxa
   VOXA_WHATSAPP_NUMBER=2348000000000
   META_WEBHOOK_VERIFY_TOKEN=voxa_meta_verify_2026
   ```

3. Run the server locally:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```

---

### 2. Mobile App Setup (Expo)

1. Install dependencies:
   ```bash
   npm install
   npx expo install expo-sqlite expo-secure-store expo-notifications expo-device expo-constants @livekit/react-native livekit-client
   ```

2. Configure your backend URL in `services/authApi.ts`:
   ```typescript
   export const API_BASE_URL = 'https://onrender.com'; // No trailing slash
   ```

3. Ensure your EAS Project ID is configured in `app.json` for Expo Push Notifications:
   ```json
   {
     "expo": {
       "scheme": "prayroom",
       "extra": {
         "eas": {
           "projectId": "your-eas-project-id"
         }
       }
     }
   }
   ```

4. Build and run a development client (required for `@livekit/react-native` WebRTC native modules):
   ```bash
   npx expo prebuild
   npx expo run:android
   # or
   npx expo run:ios
   ```

---

## Webhook Configuration

### LiveKit Webhook (Exact Listener Counts & Room Auto-Close)
1. Open your **LiveKit Cloud Dashboard → Settings → Webhooks**.
2. Add a webhook pointing to:
   ```text
   https://onrender.com
   ```
3. Subscribe to events: `participant_joined`, `participant_left`, and `room_finished`.

### Meta WhatsApp Cloud API Webhook
1. Open your **Meta App Dashboard → WhatsApp → Configuration**.
2. Set **Callback URL** to:
   ```text
   https://onrender.com
   ```
3. Set **Verify Token** to match `META_WEBHOOK_VERIFY_TOKEN` and subscribe to the `messages` field.

---

## API Reference Summary

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Service health check |
| `POST` | `/auth/request-otp` | Public | Send 6-digit SMS OTP or generate WhatsApp link |
| `POST` | `/auth/verify-otp` | Public | Verify SMS OTP and issue Bearer `auth_token` |
| `GET` | `/auth/status/{phone}` | Public | Poll WhatsApp verification status |
| `POST` | `/auth/restore-session` | Public | Validate stored token on app boot |
| `POST` | `/users/profile` | Bearer | Update display name, bandwidth mode & fellowships |
| `POST` | `/users/push-token` | Bearer | Register device Expo Push Token |
| `GET` | `/rooms` | Public | List active live and scheduled prayer rooms |
| `POST` | `/rooms/create` | Bearer | Create a room & notify fellowship members |
| `GET` | `/rooms/search?q=` | Public | Search active rooms by title, host, or circle |
| `GET` | `/rooms/history` | Public | Fetch completed prayer watches by phone or circle |
| `POST` | `/rooms/{id}/token` | Bearer | Mint LiveKit JWT with stage/listener permissions |
| `POST` | `/rooms/{id}/grant-stage` | Bearer (Host) | Pass or revoke speaker microphone permission |
| `POST` | `/rooms/{id}/go-live` | Bearer (Host) | Transition a scheduled watch to live |
| `POST` | `/rooms/{id}/end` | Bearer (Host) | End a live room and log activity |

---

## v1.1 Future Roadmap

- [ ] **Host Followership & Alerts**: `UserFollow` table + `POST /users/follow/{host_phone}` so followers receive push notifications whenever a favorite prayer leader goes live.
- [ ] **Soft Hymn Background Audio**: Bundled low-bitrate instrumental loops (`Still Waters`, `Upper Room Pad`, `Amazing Grace`) synced via LiveKit Data Messages for zero-data local playback.

---

## Compliance & Support

* **Privacy Policy**: `/privacy-policy`
* **Terms of Service**: `/terms-of-service`
* **Data Deletion Instructions**: `/data-deletion`
* **Contact**: `support@voxaconnect.app` (Lagos, Nigeria)


## 1. Host Followership & Push Notifications
- [ ] **Backend (`models.py`)**: Add `UserFollow` table (`follower_phone`, `host_phone`) with unique constraint on `(follower_phone, host_phone)`.
- [ ] **Backend (`main.py`)**:
   - [ ] `POST /users/follow/{host_phone}` (follow a prayer host)
   - [ ] `DELETE /users/follow/{host_phone}` (unfollow a prayer host)
   - [ ] `GET /users/following` (list followed hosts & follower counts)
   - [ ] Update `POST /rooms/create` to merge `expo_push_token`s from both **Circle Members** and **Host Followers** (deduplicated).
- [ ] **Frontend (`app/room/[id].tsx` & `circles.tsx`)**: Add one-tap **+ Follow / Following** toggle badge next to host names.

## 2. Soft Hymn Background Audio (Zero-Data Local Playback)
- [ ] **Assets (`assets/audio/`)**: Bundle 3 royalty-free instrumental loops compressed to 48 kbps mono `.mp3`/`.m4a` (~350 KB each):
   - `still-waters.mp3` (Gentle piano)
   - `upper-room.mp3` (Warm ambient strings/pad)
   - `amazing-grace.mp3` (Soft instrumental hymn)
- [ ] **Frontend (`constants/hymns.ts`)**: Define `BUILT_IN_HYMNS` metadata & asset `require()` paths.
- [ ] **Frontend (`app/room/[id].tsx`)**:
   - [ ] Add Host Hymn Picker modal (`Soft Hymn` button in Host Tools Ribbon).
   - [ ] Broadcast `{ type: "HYMN_STATE", trackId }` via LiveKit `publishData`.
   - [ ] Play selected track locally via `expo-av` (`isLooping: true`, `volume: 0.2`, `shouldDuckAndroid: false`) with a listener **Mute Hymn** toggle.
