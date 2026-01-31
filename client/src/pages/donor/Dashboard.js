import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'react-query';
import { Heart, User, MessageCircle, MapPin, Clock, AlertTriangle } from 'lucide-react';
import { donorAPI, matchAPI, requestAPI } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { formatTimeAgo, getUrgencyColor } from '../../utils/helpers';
import LoadingSpinner from '../../components/LoadingSpinner';

const DonorDashboard = () => {
  const { user } = useAuth();

  const { data: profile, isLoading: profileLoading } = useQuery(
    'donor-profile',
    donorAPI.getProfile,
    { enabled: !!user }
  );

  const { data: matches, isLoading: matchesLoading } = useQuery(
    'donor-matches',
    matchAPI.getDonorMatches,
    { enabled: !!user }
  );

  const { data: nearbyRequests, isLoading: requestsLoading } = useQuery(
    'nearby-requests',
    () => {
      if (profile?.data?.latitude && profile?.data?.longitude) {
        return requestAPI.getNearbyRequests({
          latitude: profile.data.latitude,
          longitude: profile.data.longitude,
          limit: 5
        });
      }
      return Promise.resolve({ data: [] });
    },
    { 
      enabled: !!profile?.data?.latitude && !!profile?.data?.longitude,
      refetchInterval: 30000 // Refresh every 30 seconds
    }
  );

  if (profileLoading) {
    return <LoadingSpinner message="Loading your dashboard..." />;
  }

  const hasProfile = profile?.data;
  const recentMatches = matches?.data?.slice(0, 3) || [];
  const emergencyRequests = nearbyRequests?.data?.filter(req => req.urgency === 'emergency') || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Welcome back, {hasProfile ? profile.data.first_name : user.email}!
        </h1>
        <p className="text-gray-600 dark:text-gray-400 mt-2">
          Your donation dashboard - helping save lives in your community
        </p>
      </div>

      {/* Profile Setup Alert */}
      {!hasProfile && (
        <div className="mb-8 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
          <div className="flex items-start space-x-3">
            <AlertTriangle className="h-5 w-5 text-yellow-600 dark:text-yellow-400 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                Complete Your Profile
              </h3>
              <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
                Set up your donor profile to start receiving donation requests and help save lives.
              </p>
              <div className="mt-3">
                <Link
                  to="/donor/profile"
                  className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-yellow-800 dark:text-yellow-200 bg-yellow-100 dark:bg-yellow-800 hover:bg-yellow-200 dark:hover:bg-yellow-700"
                >
                  Complete Profile
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Requests Alert */}
      {emergencyRequests.length > 0 && (
        <div className="mb-8 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex items-start space-x-3">
            <Heart className="h-5 w-5 text-red-600 dark:text-red-400 mt-0.5 animate-pulse" />
            <div className="flex-1">
              <h3 className="text-sm font-medium text-red-800 dark:text-red-200">
                Emergency Requests Nearby
              </h3>
              <p className="text-sm text-red-700 dark:text-red-300 mt-1">
                {emergencyRequests.length} emergency donation request{emergencyRequests.length > 1 ? 's' : ''} in your area need immediate attention.
              </p>
              <div className="mt-3">
                <Link
                  to="/donor/matches"
                  className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-white bg-red-600 hover:bg-red-700"
                >
                  View Emergency Requests
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-8">
          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="card p-6">
              <div className="flex items-center">
                <div className="p-2 bg-primary-100 dark:bg-primary-900 rounded-lg">
                  <Heart className="h-6 w-6 text-primary-600 dark:text-primary-400" />
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                    Active Matches
                  </p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    {matches?.data?.filter(m => m.status === 'pending').length || 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="card p-6">
              <div className="flex items-center">
                <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
                  <User className="h-6 w-6 text-green-600 dark:text-green-400" />
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                    Lives Helped
                  </p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    {matches?.data?.filter(m => m.status === 'accepted').length || 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="card p-6">
              <div className="flex items-center">
                <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
                  <MessageCircle className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                    Messages
                  </p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">
                    0
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Matches */}
          <div className="card">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Recent Matches
                </h2>
                <Link
                  to="/donor/matches"
                  className="text-primary-600 hover:text-primary-500 dark:text-primary-400 text-sm font-medium"
                >
                  View All
                </Link>
              </div>
            </div>
            <div className="p-6">
              {matchesLoading ? (
                <LoadingSpinner size="small" message="Loading matches..." />
              ) : recentMatches.length > 0 ? (
                <div className="space-y-4">
                  {recentMatches.map((match) => (
                    <div key={match.id} className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-1 text-xs font-medium rounded-full ${getUrgencyColor(match.urgency)}`}>
                            {match.urgency.toUpperCase()}
                          </span>
                          <span className="text-sm font-medium text-gray-900 dark:text-white">
                            {match.request_type.charAt(0).toUpperCase() + match.request_type.slice(1)} Request
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                          {match.patient_name} at {match.hospital_name}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
                          {formatTimeAgo(match.request_created_at)}
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                          match.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          match.status === 'accepted' ? 'bg-green-100 text-green-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {match.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Heart className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-500 dark:text-gray-400">
                    No matches yet. Complete your profile to start receiving requests.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Availability Status */}
          {hasProfile && (
            <div className="card p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                Availability Status
              </h3>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className={`w-3 h-3 rounded-full ${
                    profile.data.is_available ? 'bg-green-500' : 'bg-red-500'
                  }`}></div>
                  <span className="text-sm font-medium text-gray-900 dark:text-white">
                    {profile.data.is_available ? 'Available' : 'Unavailable'}
                  </span>
                </div>
                <Link
                  to="/donor/profile"
                  className="text-primary-600 hover:text-primary-500 dark:text-primary-400 text-sm font-medium"
                >
                  Update
                </Link>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-500 mt-2">
                {profile.data.availability_type === 'emergency_only' 
                  ? 'Emergency requests only'
                  : profile.data.availability_type === 'unavailable'
                  ? 'Currently unavailable'
                  : 'Available for all requests'
                }
              </p>
            </div>
          )}

          {/* Profile Summary */}
          {hasProfile && (
            <div className="card p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                Profile Summary
              </h3>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600 dark:text-gray-400">Blood Group</span>
                  <span className="text-sm font-medium text-gray-900 dark:text-white">
                    {profile.data.blood_group}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600 dark:text-gray-400">Donor Type</span>
                  <span className="text-sm font-medium text-gray-900 dark:text-white">
                    {profile.data.donor_type.charAt(0).toUpperCase() + profile.data.donor_type.slice(1)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600 dark:text-gray-400">Location</span>
                  <span className="text-sm font-medium text-gray-900 dark:text-white">
                    {profile.data.city}, {profile.data.state}
                  </span>
                </div>
              </div>
              <Link
                to="/donor/profile"
                className="block w-full text-center mt-4 text-primary-600 hover:text-primary-500 dark:text-primary-400 text-sm font-medium"
              >
                View Full Profile
              </Link>
            </div>
          )}

          {/* Quick Actions */}
          <div className="card p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Quick Actions
            </h3>
            <div className="space-y-3">
              <Link
                to="/donor/matches"
                className="flex items-center space-x-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <Heart className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                <span className="text-sm font-medium text-gray-900 dark:text-white">
                  View Matches
                </span>
              </Link>
              <Link
                to="/donor/messages"
                className="flex items-center space-x-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <MessageCircle className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                <span className="text-sm font-medium text-gray-900 dark:text-white">
                  Messages
                </span>
              </Link>
              <Link
                to="/donor/profile"
                className="flex items-center space-x-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <User className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                <span className="text-sm font-medium text-gray-900 dark:text-white">
                  Edit Profile
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DonorDashboard;