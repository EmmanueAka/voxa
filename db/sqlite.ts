import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';

export interface UserSession {
	phone_number: string;
	display_name: string | null;
	avatar_uri: string | null;
	is_verified: number;
	verification_channel: 'sms' | 'whatsapp';
	auth_token: string | null;
}

let _db: SQLite.SQLiteDatabase | null = null;

function getDb(): SQLite.SQLiteDatabase {
	if (!_db) {
		_db = SQLite.openDatabaseSync('voxa.db');
	}
	return _db;
}

export function initDatabase(): void {
	getDb().execSync(`
    CREATE TABLE IF NOT EXISTS user_session (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      phone_number TEXT NOT NULL,
      display_name TEXT,
      avatar_uri TEXT,
      is_verified INTEGER DEFAULT 0,
      verification_channel TEXT DEFAULT 'sms',
      auth_token TEXT
    );
  `);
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

export function markUserVerified(authToken: string): void {
	getDb().runSync(
		`UPDATE user_session SET is_verified = 1, auth_token = ? WHERE id = 1;`,
		[authToken]
	);
}

export function completeUserProfile(
	displayName: string,
	avatarUri?: string
): void {
	getDb().runSync(
		`UPDATE user_session SET display_name = ?, avatar_uri = ? WHERE id = 1;`,
		[displayName, avatarUri ?? null]
	);
}

export function getUserSession(): UserSession | null {
	return (
		getDb().getFirstSync<UserSession>(
			'SELECT phone_number, display_name, avatar_uri, is_verified, verification_channel, auth_token FROM user_session WHERE id = 1;'
		) ?? null
	);
}

export async function clearUserSession(): Promise<void> {
	await SecureStore.deleteItemAsync('voxa_auth_token');
	getDb().runSync('DELETE FROM user_session WHERE id = 1;');
}
