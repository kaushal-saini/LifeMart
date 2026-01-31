-- Sample test data for LifeMart
-- Run after schema.sql

-- Insert test users
INSERT INTO users (email, password_hash, phone, role, is_verified) VALUES
('john.donor@email.com', '$2b$10$rQZ8kHp0rQZ8kHp0rQZ8kOp0rQZ8kHp0rQZ8kHp0rQZ8kHp0rQZ8k', '+1234567890', 'donor', true),
('jane.donor@email.com', '$2b$10$rQZ8kHp0rQZ8kHp0rQZ8kOp0rQZ8kHp0rQZ8kHp0rQZ8kHp0rQZ8k', '+1234567891', 'donor', true),
('hospital@email.com', '$2b$10$rQZ8kHp0rQZ8kHp0rQZ8kOp0rQZ8kHp0rQZ8kHp0rQZ8kHp0rQZ8k', '+1234567892', 'requester', true),
('admin@lifemart.com', '$2b$10$rQZ8kHp0rQZ8kHp0rQZ8kOp0rQZ8kHp0rQZ8kHp0rQZ8kHp0rQZ8k', '+1234567893', 'admin', true);

-- Insert donor profiles
INSERT INTO donor_profiles (user_id, first_name, last_name, date_of_birth, gender, blood_group, donor_type, address, city, state, country, postal_code, latitude, longitude, emergency_contact_name, emergency_contact_phone) VALUES
(1, 'John', 'Smith', '1990-05-15', 'male', 'O+', 'both', '123 Main St', 'New York', 'NY', 'USA', '10001', 40.7128, -74.0060, 'Jane Smith', '+1234567894'),
(2, 'Jane', 'Doe', '1985-08-22', 'female', 'A+', 'blood', '456 Oak Ave', 'Los Angeles', 'CA', 'USA', '90210', 34.0522, -118.2437, 'John Doe', '+1234567895');

-- Insert medical info
INSERT INTO medical_info (donor_id, weight_kg, height_cm, medical_conditions, medications, allergies, eligible_organs) VALUES
(1, 75.5, 180, '{}', '{}', '{}', '{"kidney", "liver", "heart"}'),
(2, 65.0, 165, '{}', '{}', '{"peanuts"}', '{}');

-- Insert availability status
INSERT INTO availability_status (donor_id, is_available, availability_type) VALUES
(1, true, 'normal'),
(2, true, 'emergency_only');

-- Insert sample requests
INSERT INTO requests (requester_id, request_type, blood_group, urgency, patient_name, hospital_name, hospital_address, hospital_latitude, hospital_longitude, contact_phone, description, expires_at) VALUES
(3, 'blood', 'O+', 'emergency', 'Emergency Patient', 'City Hospital', '789 Hospital Rd, New York, NY', 40.7589, -73.9851, '+1234567896', 'Urgent blood needed for surgery', NOW() + INTERVAL '24 hours'),
(3, 'organ', NULL, 'urgent', 'Organ Patient', 'Medical Center', '321 Medical Blvd, Los Angeles, CA', 34.0689, -118.4452, '+1234567897', 'Kidney transplant needed', NOW() + INTERVAL '7 days');

-- Insert matches
INSERT INTO matches (request_id, donor_id, match_score, distance_km, status) VALUES
(1, 1, 0.95, 5.2, 'pending'),
(2, 1, 0.88, 15.7, 'pending');

-- Insert sample messages
INSERT INTO messages (match_id, sender_id, message_text) VALUES
(1, 3, 'Hello, we have an emergency blood requirement. Are you available?'),
(1, 1, 'Yes, I can help. What are the next steps?');

-- Insert audit log sample
INSERT INTO audit_logs (user_id, action, table_name, record_id, new_values, ip_address) VALUES
(1, 'CREATE', 'donor_profiles', 1, '{"first_name": "John", "last_name": "Smith"}', '192.168.1.1');

-- Password for all test users: "password123"