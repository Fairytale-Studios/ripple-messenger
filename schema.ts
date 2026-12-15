import {sqliteTable,text,integer,index} from 'drizzle-orm/sqlite-core'
export const people=sqliteTable('people',{id:text().primaryKey(),handle:text().notNull().unique()})
export const rooms=sqliteTable('rooms',{id:text().primaryKey(),name:text().notNull(),a:text(),b:text()})
export const messages=sqliteTable('messages',{id:integer().primaryKey({autoIncrement:true}),room:text().notNull(),author:text().notNull(),body:text().notNull(),stamp:integer().notNull(),file:text().unique(),size:integer(),filename:text(),gif:integer()},t=>[index('timeline').on(t.room,t.id),index('rate').on(t.author,t.stamp)])
