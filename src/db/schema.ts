import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  fullName: text('full_name').notNull().default('LandHub Member'),
  role: text('role').notNull().default('buyer'), // 'buyer' | 'seller' | 'admin'
  city: text('city').notNull().default(''),
  verifiedAccount: boolean('verified_account').notNull().default(false),
  isSuspended: boolean('is_suspended').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const properties = pgTable('properties', {
  id: serial('id').primaryKey(),
  sellerId: integer('seller_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(), // 'Agricultural' | 'Residential Plot' | 'Commercial' | 'Farmhouse' | 'Orchard & Estate'
  state: text('state').notNull(),
  district: text('district').notNull(),
  city: text('city').notNull(),
  village: text('village').notNull().default(''),
  address: text('address').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  areaValue: doublePrecision('area_value').notNull(),
  areaUnit: text('area_unit').notNull().default('Acres'), // 'Acres' | 'Bigha' | 'Sq. Yards'
  areaAcresNormalized: doublePrecision('area_acres_normalized').notNull(),
  expectedPriceInr: doublePrecision('expected_price_inr').notNull(),
  pricePerAcreInr: doublePrecision('price_per_acre_inr').notNull(),
  roadConnectivity: text('road_connectivity').notNull(),
  waterAvailability: text('water_availability').notNull(),
  electricityAvailability: text('electricity_availability').notNull(),
  usageDetails: text('usage_details').notNull(),
  imagesJson: text('images_json').notNull().default('[]'),
  videosJson: text('videos_json').notNull().default('[]'),
  contactName: text('contact_name').notNull(),
  contactPhone: text('contact_phone').notNull(),
  contactEmail: text('contact_email').notNull(),
  contactWhatsapp: text('contact_whatsapp').notNull(),
  listingStatus: text('listing_status').notNull().default('pending_review'), // 'pending_review' | 'approved' | 'rejected' | 'removed'
  verificationStatus: text('verification_status').notNull().default('unverified'), // 'unverified' | 'documents_submitted' | 'verified'
  verificationNote: text('verification_note').notNull().default(''),
  featured: boolean('featured').notNull().default(false),
  viewsCount: integer('views_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const ownershipDocuments = pgTable('ownership_documents', {
  id: serial('id').primaryKey(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  sellerId: integer('seller_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  documentType: text('document_type').notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  fileDataBase64: text('file_data_base64').notNull(),
  reviewStatus: text('review_status').notNull().default('pending'), // 'pending' | 'verified' | 'rejected'
  reviewRemarks: text('review_remarks').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const favorites = pgTable('favorites', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const enquiries = pgTable('enquiries', {
  id: serial('id').primaryKey(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  buyerId: integer('buyer_id').references(() => users.id, { onDelete: 'set null' }),
  sellerId: integer('seller_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  buyerName: text('buyer_name').notNull(),
  buyerPhone: text('buyer_phone').notNull(),
  buyerEmail: text('buyer_email').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('new'), // 'new' | 'contacted' | 'site_visit_scheduled' | 'closed'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const propertyReports = pgTable('property_reports', {
  id: serial('id').primaryKey(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  reporterId: integer('reporter_id').references(() => users.id, { onDelete: 'set null' }),
  reporterEmail: text('reporter_email').notNull(),
  reason: text('reason').notNull(),
  details: text('details').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'investigating' | 'resolved' | 'dismissed'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const otpChallenges = pgTable('otp_challenges', {
  id: serial('id').primaryKey(),
  identifier: text('identifier').notNull(),
  channel: text('channel').notNull(), // 'email' | 'phone'
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  consumed: boolean('consumed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  actorUid: text('actor_uid').notNull().default(''),
  actorName: text('actor_name').notNull().default('System'),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: integer('target_id'),
  summary: text('summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  properties: many(properties),
  favorites: many(favorites),
}));

export const propertiesRelations = relations(properties, ({ one, many }) => ({
  seller: one(users, {
    fields: [properties.sellerId],
    references: [users.id],
  }),
  documents: many(ownershipDocuments),
  enquiries: many(enquiries),
  reports: many(propertyReports),
}));
