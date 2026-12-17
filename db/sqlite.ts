import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';

export interface UserSession {
	phone_number: string;
	display_name: string | null;
	avatar_uri: string | null;
	is_verified: number;
	verification_channel: 'sms' | 'whatsapp';
	auth_token: string | null;
	low_bandwidth: number;
	joined_circles: string;
}

export interface LocalActivityItem {
	id: string;
	room_id: string;
	phone_number: string;
	room_title: string;
	circle: string;
	action: 'created' | 'joined' | 'ended';
	timestamp: string;
}

let _db: SQLite.SQLiteDatabase | null = null;

function getDb(): SQLite.SQLiteDatabase {
	if (!_db) {
		_db = SQLite.openDatabaseSync('voxa.db');
	}
	return _db;
}

export function initDatabase(): void {
	const db = getDb();

	db.execSync(
		`CREATE TABLE IF NOT EXISTS user_session (
			id INTEGER PRIMARY KEY CHECK (id = 1),
			phone_number TEXT NOT NULL,
			display_name TEXT,
			avatar_uri TEXT,
			is_verified INTEGER DEFAULT 0,
			verification_channel TEXT DEFAULT 'sms',
			auth_token TEXT,
			low_bandwidth INTEGER DEFAULT 1,
			joined_circles TEXT DEFAULT '[]'
		);`
	);

	db.execSync(
		`CREATE TABLE IF NOT EXISTS activity_history (
			id TEXT PRIMARY KEY,
			phone_number TEXT NOT NULL DEFAULT '',
			room_id TEXT NOT NULL,
			room_title TEXT NOT NULL,
			circle TEXT,
			action TEXT NOT NULL,
			timestamp TEXT NOT NULL
		);`
	);

	db.execSync(
		`CREATE TABLE IF NOT EXISTS cached_rooms (
			id TEXT PRIMARY KEY,
			title TEXT NOT NULL,
			host TEXT NOT NULL,
			host_phone TEXT DEFAULT '',
			topic TEXT,
			circle TEXT,
			status TEXT DEFAULT 'live',
			listeners INTEGER DEFAULT 1,
			schedule_label TEXT,
			featured INTEGER DEFAULT 0
		);`
	);

	try {
		db.execSync(`ALTER TABLE user_session ADD COLUMN low_bandwidth INTEGER DEFAULT 1;`);
	} catch {}
	try {
		db.execSync(`ALTER TABLE user_session ADD COLUMN joined_circles TEXT DEFAULT '[]';`);
	} catch {}
	try {
		db.execSync(`ALTER TABLE cached_rooms ADD COLUMN host_phone TEXT DEFAULT '';`);
	} catch {}
	try {
		db.execSync(`ALTER TABLE activity_history ADD COLUMN phone_number TEXT NOT NULL DEFAULT '';`);
	} catch {}
}

export function logLocalActivity(item: LocalActivityItem): void {
	const phone = (item.phone_number || getUserSession()?.phone_number || '').trim();
	if (!phone) return;

	getDb().runSync(
		`INSERT OR REPLACE INTO activity_history (id, phone_number, room_id, room_title, circle, action, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?);`,
		[
			item.id,
			phone,
			item.room_id,
			item.room_title,
			item.circle || 'Morning Prayer Circle',
			item.action,
			item.timestamp,
		]
	);
}

export function getLocalActivity(phoneNumber?: string): LocalActivityItem[] {
	const activePhone = (phoneNumber || getUserSession()?.phone_number || '').trim();
	if (!activePhone) return [];
	return getDb().getAllSync<LocalActivityItem>(
		`SELECT * FROM activity_history WHERE phone_number = ? ORDER BY timestamp DESC LIMIT 50;`,
		[activePhone]
	);
}

export function savePendingPhone(
	phoneNumber: string,
	channel: 'sms' | 'whatsapp'
): void {
	getDb().runSync(
		`INSERT OR REPLACE INTO user_session (id, phone_number, is_verified, verification_channel) 
     VALUES (1, ?, 0, ?);`,
		[phoneNumber, channel]
	);
}

export function markUserVerified(
	authToken: string,
	profile?: {
		display_name?: string | null;
		avatar_url?: string | null;
		low_bandwidth?: boolean;
		joined_circles?: string[];
	}
): void {
	if (profile) {
		getDb().runSync(
			`UPDATE user_session 
       SET is_verified = 1, 
           auth_token = ?, 
           display_name = COALESCE(?, display_name), 
           avatar_uri = COALESCE(?, avatar_uri), 
           low_bandwidth = ?, 
           joined_circles = ? 
       WHERE id = 1;`,
			[
				authToken,
				profile.display_name ?? null,
				profile.avatar_url ?? null,
				profile.low_bandwidth === false ? 0 : 1,
				JSON.stringify(profile.joined_circles ?? []),
			]
		);
	} else {
		getDb().runSync(
			`UPDATE user_session SET is_verified = 1, auth_token = ? WHERE id = 1;`,
			[authToken]
		);
	}
}


export function getUserSession(): UserSession | null {
	try {
		return (
			getDb().getFirstSync<UserSession>(
				`SELECT phone_number, display_name, avatar_uri, is_verified, verification_channel, auth_token, low_bandwidth, joined_circles 
       FROM user_session WHERE id = 1;`
			) ?? null
		);
	} catch (error) {
		console.warn('user_session table not ready yet:', error);
		return null;
	}
}

export async function clearUserSession(): Promise<void> {
	await SecureStore.deleteItemAsync('voxa_auth_token').catch(() => {});
	getDb().runSync('DELETE FROM user_session WHERE id = 1;');
}

export interface CachedPrayerRoom {
	id: string;
	title: string;
	host: string;
	topic: string;
	circle: string;
	status: 'live' | 'scheduled' | 'ended';
	listeners: number;
	scheduleLabel?: string;
	featured?: boolean;
	hostPhone?: string;
	isHost?: boolean;
	createdAt?: string;
}

export function saveCachedRooms(rooms: CachedPrayerRoom[]): void {
	const db = getDb();
	db.execSync('DELETE FROM cached_rooms;');
	for (const r of rooms) {
		db.runSync(
			`INSERT INTO cached_rooms (id, title, host, host_phone, topic, circle, status, listeners, schedule_label, featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
			[
				r.id,
				r.title,
				r.host,
				r.hostPhone ?? '',
				r.topic,
				r.circle,
				r.status,
				r.listeners,
				r.scheduleLabel ?? null,
				r.featured ? 1 : 0,
			]
		);
	}
}

export function getCachedRooms(): CachedPrayerRoom[] {
	const rows = getDb().getAllSync<any>('SELECT * FROM cached_rooms;');
	return rows.map((r) => ({
		id: r.id,
		title: r.title,
		host: r.host,
		hostPhone: r.host_phone ?? '',
		topic: r.topic,
		circle: r.circle,
		status:
			r.status === 'scheduled'
				? 'scheduled'
				: r.status === 'ended'
					? 'ended'
					: 'live',
		listeners: r.listeners,
		scheduleLabel: r.schedule_label ?? undefined,
		featured: r.featured === 1,
	}));
}

export function getParsedCircles(): string[] {
	const session = getUserSession();
	if (!session?.joined_circles) return [];
	try {
		const parsed = JSON.parse(session.joined_circles);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

export function updateLowBandwidthSetting(lowBandWidth: boolean): void {
	getDb().runSync(
		`UPDATE user_session SET low_bandwidth = ? WHERE id = 1;`,
		[lowBandWidth ? 1 : 0]
	);
}

export function completeUserProfile(
	displayName: string,
	avatarUri?: string,
	lowBandwidth: boolean = true,
	circles: string[] = []
): void {
	getDb().runSync(
		`UPDATE user_session SET display_name = ?, avatar_uri = ?, low_bandwidth = ?, joined_circles = ? WHERE id = 1;`,
		[
			displayName,
			avatarUri ?? null,
			lowBandwidth ? 1 : 0,
			JSON.stringify(circles),
		]
	);
}
