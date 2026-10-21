-- Add columns for memory pins to the existing moments table
-- Run this in your Supabase SQL editor

-- Add location columns
ALTER TABLE moments 
ADD COLUMN IF NOT EXISTS latitude DECIMAL(10, 8),
ADD COLUMN IF NOT EXISTS longitude DECIMAL(11, 8);

-- Add review and rating columns
ALTER TABLE moments 
ADD COLUMN IF NOT EXISTS review TEXT,
ADD COLUMN IF NOT EXISTS rating INTEGER DEFAULT 0 CHECK (rating >= 0 AND rating <= 5);

-- Add image URL column (if not already exists)
ALTER TABLE moments 
ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Add images column for multiple images (JSON array)
ALTER TABLE moments 
ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb;

-- Add pin type column to distinguish between regular posts and memory pins
ALTER TABLE moments 
ADD COLUMN IF NOT EXISTS pin_type VARCHAR(20) DEFAULT 'post' CHECK (pin_type IN ('post', 'memory_pin'));

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_moments_pin_type ON moments(pin_type);
CREATE INDEX IF NOT EXISTS idx_moments_location ON moments(latitude, longitude) WHERE latitude IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_moments_images ON moments USING GIN (images) WHERE images IS NOT NULL;

-- Update existing records to have pin_type
UPDATE moments 
SET pin_type = 'post' 
WHERE pin_type IS NULL;

-- Add RLS policies for memory pins (if using RLS)
-- Allow users to read their own pins and all pins
-- Allow users to insert their own pins
-- Allow users to update their own pins
-- Allow users to delete their own pins

-- ============================================
-- Create special_days table
-- ============================================
CREATE TABLE IF NOT EXISTS special_days (
    id VARCHAR(255) PRIMARY KEY,
    "user" VARCHAR(255) NOT NULL,
    date DATE NOT NULL,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('birthday', 'anniversary', 'personal', 'other')),
    repeat VARCHAR(3) NOT NULL CHECK (repeat IN ('yes', 'no')),
    year INTEGER NOT NULL,
    month INTEGER NOT NULL CHECK (month >= 0 AND month <= 11),
    day INTEGER NOT NULL CHECK (day >= 1 AND day <= 31),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_special_days_user ON special_days("user");
CREATE INDEX IF NOT EXISTS idx_special_days_date ON special_days(date);
CREATE INDEX IF NOT EXISTS idx_special_days_year_repeat ON special_days(year, repeat);

-- Enable RLS (Row Level Security)
ALTER TABLE special_days ENABLE ROW LEVEL SECURITY;

-- RLS policies for special_days
-- Allow users to read their own special days
CREATE POLICY "Users can view own special days" ON special_days
    FOR SELECT USING (auth.uid()::text = "user");

-- Allow users to insert their own special days
CREATE POLICY "Users can insert own special days" ON special_days
    FOR INSERT WITH CHECK (auth.uid()::text = "user");

-- Allow users to update their own special days
CREATE POLICY "Users can update own special days" ON special_days
    FOR UPDATE USING (auth.uid()::text = "user");

-- Allow users to delete their own special days
CREATE POLICY "Users can delete own special days" ON special_days
    FOR DELETE USING (auth.uid()::text = "user");
