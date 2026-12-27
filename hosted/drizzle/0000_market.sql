CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT NOT NULL UNIQUE,fullName TEXT NOT NULL,email TEXT NOT NULL UNIQUE,phone TEXT NOT NULL,location TEXT NOT NULL,userType TEXT NOT NULL,primarySkill TEXT,isAvailable INTEGER DEFAULT 1,salt TEXT NOT NULL,hash TEXT NOT NULL,createdAt TEXT DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE TABLE sessions(token TEXT PRIMARY KEY,userId INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE limits(bucket TEXT PRIMARY KEY,hits INTEGER NOT NULL,expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE jobs(id INTEGER PRIMARY KEY,employerId INTEGER NOT NULL REFERENCES users(id),title TEXT NOT NULL,description TEXT NOT NULL,category TEXT NOT NULL,location TEXT NOT NULL,wage TEXT NOT NULL,duration TEXT,isActive INTEGER DEFAULT 1,createdAt TEXT DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE TABLE applications(id INTEGER PRIMARY KEY,jobId INTEGER NOT NULL REFERENCES jobs(id),workerId INTEGER NOT NULL REFERENCES users(id),status TEXT DEFAULT 'pending',appliedAt TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(jobId,workerId));
--> statement-breakpoint
CREATE TABLE ratings(id INTEGER PRIMARY KEY,jobId INTEGER REFERENCES jobs(id),workerId INTEGER REFERENCES users(id),employerId INTEGER REFERENCES users(id),rating INTEGER,comment TEXT,createdAt TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(workerId,employerId));
--> statement-breakpoint
CREATE TABLE conversations(id INTEGER PRIMARY KEY,participant1Id INTEGER REFERENCES users(id),participant2Id INTEGER REFERENCES users(id),jobId INTEGER,createdAt TEXT DEFAULT CURRENT_TIMESTAMP,lastMessageAt TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(participant1Id,participant2Id));
--> statement-breakpoint
CREATE TABLE messages(id INTEGER PRIMARY KEY,conversationId INTEGER REFERENCES conversations(id),senderId INTEGER REFERENCES users(id),content TEXT,sentAt TEXT DEFAULT CURRENT_TIMESTAMP,readAt TEXT);
--> statement-breakpoint
CREATE TABLE notifications(id INTEGER PRIMARY KEY,userId INTEGER REFERENCES users(id),message TEXT,type TEXT,createdAt TEXT DEFAULT CURRENT_TIMESTAMP,readAt TEXT);
--> statement-breakpoint
CREATE INDEX inbox ON messages(conversationId,id);
--> statement-breakpoint
CREATE INDEX alerts ON notifications(userId,id);
--> statement-breakpoint
CREATE INDEX postings ON jobs(employerId,id);
--> statement-breakpoint
CREATE INDEX applied ON applications(workerId,id);
