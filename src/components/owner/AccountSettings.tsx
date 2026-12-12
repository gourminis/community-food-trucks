import React, { useState, useEffect } from 'react';
import { 
  User, Mail, Phone, Lock, Camera, CheckCircle2, 
  AlertTriangle, Shield, KeyRound, ArrowRight, Eye, EyeOff, 
  RefreshCw, Info, Check, ShieldCheck, FileText, AlertCircle, HelpCircle, CreditCard, Star
} from 'lucide-react';
import { useAuth } from '../../firebase';
import { userService } from '../../services/userService';
import { truckService } from '../../services/truckService';
import { useDebouncedCallback } from '../../hooks/useDebounce';
import { VendorReviewInput } from './VendorReviewInput';
import { Truck } from '../../types';

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&q=80',
];

export function AccountSettings() {
  const { currentUser, userProfile, role, refreshProfile } = useAuth();

  // Profile info state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [customPhotoInput, setCustomPhotoInput] = useState('');
  const [showCustomPhotoInput, setShowCustomPhotoInput] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Email change state
  const [newEmail, setNewEmail] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [showEmailPassword, setShowEmailPassword] = useState(false);
  const [changingEmail, setChangingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ type: 'success' | 'error' | 'pending'; message: string } | null>(null);

  // Password update state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Trucks for review widget config
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [loadingTrucks, setLoadingTrucks] = useState(false);

  // Synchronize state from userProfile
  useEffect(() => {
    if (userProfile) {
      setFirstName(userProfile.firstName || '');
      setLastName(userProfile.lastName || '');
      setDisplayName(userProfile.name || '');
      setPhone(userProfile.phone || '');
      setPhotoURL(userProfile.photoURL || currentUser?.photoURL || '');
    } else if (currentUser) {
      const parts = (currentUser.displayName || '').split(' ');
      setFirstName(parts[0] || '');
      setLastName(parts.slice(1).join(' ') || '');
      setDisplayName(currentUser.displayName || currentUser.email?.split('@')[0] || '');
      setPhotoURL(currentUser.photoURL || '');
    }
  }, [userProfile, currentUser]);

  useEffect(() => {
    if (currentUser && role === 'truck_owner') {
      setLoadingTrucks(true);
      truckService.getTrucksByOwner(currentUser.uid)
        .then(setTrucks)
        .catch(console.error)
        .finally(() => setLoadingTrucks(false));
    }
  }, [currentUser, role]);

  const executeProfileSave = async (profileData: {
    firstName: string;
    lastName: string;
    displayName: string;
    phone: string;
    photoURL: string;
  }) => {
    if (!currentUser) return;
    setSavingProfile(true);
    setProfileFeedback(null);

    try {
      const computedName = profileData.displayName.trim() || `${profileData.firstName.trim()} ${profileData.lastName.trim()}`.trim();
      await userService.updateProfileInfo(
        currentUser.uid,
        {
          firstName: profileData.firstName.trim(),
          lastName: profileData.lastName.trim(),
          name: computedName,
          phone: profileData.phone.trim(),
          photoURL: profileData.photoURL.trim(),
        },
        currentUser
      );

      await refreshProfile();
      setProfileFeedback({
        type: 'success',
        message: 'Personal profile information successfully saved.'
      });
    } catch (err: any) {
      console.error(err);
      setProfileFeedback({
        type: 'error',
        message: err.message || 'Failed to update profile settings.'
      });
    } finally {
      setSavingProfile(false);
    }
  };

  // 500ms debounce handler for profile settings
  const { run: debouncedSaveProfile, flush: flushSaveProfile } = useDebouncedCallback(
    (data: { firstName: string; lastName: string; displayName: string; phone: string; photoURL: string }) =>
      executeProfileSave(data),
    500
  );

  // Handle Profile Update
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    // Bypasses the 500ms delay immediately on Save button click
    flushSaveProfile({ firstName, lastName, displayName, phone, photoURL });
  };

  // Handle Avatar selection
  const handleSelectPreset = (url: string) => {
    setPhotoURL(url);
  };

  // Handle file upload preview (converts to base64)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 800 * 1024) {
      setProfileFeedback({
        type: 'error',
        message: 'Avatar image must be smaller than 800 KB for responsive loading.'
      });
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setPhotoURL(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Handle Secure Email Change
  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    if (!newEmail.trim()) {
      setEmailFeedback({ type: 'error', message: 'Please enter a valid new email address.' });
      return;
    }

    if (!emailCurrentPassword) {
      setEmailFeedback({ type: 'error', message: 'Current password is required to verify identity.' });
      return;
    }

    setChangingEmail(true);
    setEmailFeedback(null);

    try {
      await userService.initiateSecureEmailChange(currentUser, emailCurrentPassword, newEmail.trim());
      setEmailFeedback({
        type: 'pending',
        message: `Verification link sent to ${newEmail.trim()}. Please click the link in your inbox to finalize the change. For security, your account remains active under your current address until verified.`
      });
      setNewEmail('');
      setEmailCurrentPassword('');
    } catch (err: any) {
      console.error(err);
      let errorMsg = err.message;
      if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        errorMsg = 'Incorrect current password. Please re-enter your password to authorize this change.';
      } else if (err.code === 'auth/email-already-in-use') {
        errorMsg = 'This email address is already associated with another account.';
      } else if (err.code === 'auth/requires-recent-login') {
        errorMsg = 'Session expired. Please sign out and sign back in before modifying your email address.';
      }
      setEmailFeedback({
        type: 'error',
        message: errorMsg || 'Failed to initiate email change.'
      });
    } finally {
      setChangingEmail(false);
    }
  };

  // Handle Password Update
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'error', message: 'New password must be at least 6 characters long.' });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'error', message: 'New passwords do not match.' });
      return;
    }

    setUpdatingPassword(true);
    setPasswordFeedback(null);

    try {
      await userService.updatePasswordSecure(currentUser, currentPassword, newPassword);
      setPasswordFeedback({
        type: 'success',
        message: 'Your account password has been updated successfully.'
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      console.error(err);
      let errorMsg = err.message;
      if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        errorMsg = 'Incorrect current password.';
      } else if (err.code === 'auth/weak-password') {
        errorMsg = 'The chosen password is too weak. Please include letters and numbers.';
      }
      setPasswordFeedback({
        type: 'error',
        message: errorMsg || 'Failed to update password.'
      });
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Account Overview Header */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              {photoURL ? (
                <img 
                  src={photoURL} 
                  alt={displayName || 'User Avatar'} 
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-indigo-100 shadow-xs"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center font-bold text-xl shadow-2xs">
                  {(firstName?.[0] || displayName?.[0] || currentUser?.email?.[0] || 'U').toUpperCase()}
                </div>
              )}
              <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full border-2 border-white" title="Account Active" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">
                  {displayName || `${firstName} ${lastName}`.trim() || currentUser?.email}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-100">
                  {role.replace('_', ' ')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                <Mail className="h-3.5 w-3.5" />
                <span>{currentUser?.email}</span>
                <span className="text-slate-300">•</span>
                <span className="text-emerald-700 font-medium">Verified Tenant</span>
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
            <span className="block font-semibold text-slate-700 mb-0.5">Authorization Scope</span>
            {role === 'super_admin' ? (
              <span className="text-purple-700 font-bold">Tier 1: Master Site Admin (System-Wide)</span>
            ) : role === 'location_admin' ? (
              <span className="text-blue-700 font-bold">Tier 2: Location Admin (Hubs & Compliance)</span>
            ) : (
              <span className="text-emerald-700 font-bold">Tier 3: Truck Owner (Single-Tenant Isolated)</span>
            )}
          </div>
        </div>
      </div>

      {/* Module 1: Personal Information Settings */}
      <section className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Personal Information</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Update your primary vendor contact details, operating name, and public profile avatar.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="p-6 sm:p-7 space-y-6">
          {profileFeedback && (
            <div className={`p-4 rounded-xl text-xs font-semibold flex items-center gap-2.5 ${
              profileFeedback.type === 'success' 
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}>
              {profileFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{profileFeedback.message}</span>
            </div>
          )}

          {/* Profile Picture / Avatar Management */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Profile Photo / Vendor Avatar
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="relative shrink-0">
                {photoURL ? (
                  <img 
                    src={photoURL} 
                    alt="Preview" 
                    className="w-20 h-20 rounded-2xl object-cover border-2 border-slate-200 shadow-xs"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                    <Camera className="h-8 w-8" />
                  </div>
                )}
              </div>

              <div className="space-y-2.5 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer transition-colors">
                    <Camera className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Upload Image</span>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleFileUpload} 
                      className="hidden" 
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowCustomPhotoInput(!showCustomPhotoInput)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl bg-white hover:bg-slate-50 transition-colors"
                  >
                    Image URL Link
                  </button>

                  {photoURL && (
                    <button
                      type="button"
                      onClick={() => setPhotoURL('')}
                      className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>

                {/* Quick Presets */}
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[11px] text-slate-400 font-medium">Quick Presets:</span>
                  <div className="flex items-center gap-1.5">
                    {AVATAR_PRESETS.map((preset, idx) => (
                      <button
                        type="button"
                        key={idx}
                        onClick={() => handleSelectPreset(preset)}
                        className={`w-7 h-7 rounded-lg overflow-hidden border-2 transition-all ${
                          photoURL === preset ? 'border-indigo-600 scale-105 shadow-xs' : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img src={preset} alt={`Preset ${idx + 1}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      </button>
                    ))}
                  </div>
                </div>

                {showCustomPhotoInput && (
                  <div className="pt-1 flex items-center gap-2 max-w-md">
                    <input
                      type="url"
                      placeholder="https://example.com/photo.jpg"
                      value={customPhotoInput}
                      onChange={(e) => setCustomPhotoInput(e.target.value)}
                      className="flex-1 px-3 py-1.5 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customPhotoInput.trim()) {
                          setPhotoURL(customPhotoInput.trim());
                          setCustomPhotoInput('');
                          setShowCustomPhotoInput(false);
                        }
                      }}
                      className="px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700"
                    >
                      Apply
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Name and Contact Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                First Name
              </label>
              <input
                type="text"
                placeholder="e.g. Maria"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Last Name
              </label>
              <input
                type="text"
                placeholder="e.g. Rodriguez"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Display / Public Vendor Name
              </label>
              <input
                type="text"
                placeholder="e.g. Maria's Gourmet Tacos Co."
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Shown on truck owner profiles and receipts.
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Business Phone Number
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="tel"
                  placeholder="(425) 555-0199"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <span className="text-[11px] text-slate-400 mt-1 block">
                Used for urgent location hub & dispatch notifications.
              </span>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
            >
              {savingProfile && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              Save Profile Changes
            </button>
          </div>
        </form>
      </section>

      {/* Module 2: Dedicated, Secure Email Change Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Account Email Address</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage your login email with cryptographic re-authentication and dual-inbox verification.
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-6">
          {/* Current Email Status Pill */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Current Registered Email
              </span>
              <div className="flex items-center gap-2">
                <strong className="text-slate-900 text-base font-semibold">{currentUser?.email}</strong>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <Check className="h-3 w-3" /> Active & Verified
                </span>
              </div>
            </div>

            <span className="text-xs text-slate-500 bg-white border border-slate-200 px-3 py-1.5 rounded-lg shrink-0 font-medium">
              Primary Identity Key
            </span>
          </div>

          {/* Security Advisory Warning */}
          <div className="p-4 bg-amber-50/80 border border-amber-200/90 rounded-xl text-xs text-amber-900 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-amber-900">
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              <span>Anti-Takeover Verification Safeguard</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              To guarantee account integrity and protect food truck payouts:
            </p>
            <ul className="list-disc list-inside space-y-1 text-slate-600 pl-1">
              <li>You must enter your current password to authorize an email change request.</li>
              <li>A verification email will be dispatched to the <strong>new email address</strong>.</li>
              <li>Your current email remains active for sign-in until the new address is verified.</li>
            </ul>
          </div>

          {emailFeedback && (
            <div className={`p-4 rounded-xl text-xs font-semibold flex items-start gap-2.5 ${
              emailFeedback.type === 'pending'
                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                : emailFeedback.type === 'success' 
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}>
              {emailFeedback.type === 'pending' ? (
                <Info className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
              ) : emailFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              )}
              <span className="leading-relaxed">{emailFeedback.message}</span>
            </div>
          )}

          {/* Email Update Form */}
          <form onSubmit={handleChangeEmail} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  New Email Address *
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    placeholder="partner@bellevuetrucks.com"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Confirm Current Password *
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type={showEmailPassword ? 'text' : 'password'}
                    required
                    placeholder="Enter current password"
                    value={emailCurrentPassword}
                    onChange={(e) => setEmailCurrentPassword(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEmailPassword(!showEmailPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                  >
                    {showEmailPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3">
              <button
                type="submit"
                disabled={changingEmail}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
              >
                {changingEmail && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                Send Email Verification Link
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Module 3: Password & Security Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Password & Authentication</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Update your login credentials with step-up authentication.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleUpdatePassword} className="p-6 sm:p-7 space-y-4">
          {passwordFeedback && (
            <div className={`p-4 rounded-xl text-xs font-semibold flex items-center gap-2.5 ${
              passwordFeedback.type === 'success' 
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}>
              {passwordFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{passwordFeedback.message}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Current Password *
            </label>
            <div className="relative max-w-md">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full pl-9 pr-10 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                New Password *
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Confirm New Password *
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex justify-end pt-3">
            <button
              type="submit"
              disabled={updatingPassword}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
            >
              {updatingPassword && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              Update Account Password
            </button>
          </div>
        </form>
      </section>

      {/* Module 3.2: Reputation Integration Settings (Review Widgets) */}
      {role === 'truck_owner' && (
        <section className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
          <div className="p-6 sm:p-7 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <Star className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Reputation & Review Widgets</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure external widget IDs to display live, real-time customer feedback on your public profile.
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-7">
            {trucks.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {trucks.map(truck => (
                  <VendorReviewInput 
                    key={truck.id} 
                    truckId={truck.id} 
                    initialValue={truck.reviewWidgetId}
                    initialGoogleValue={truck.googleWidgetId || truck.reviewWidgetId}
                    initialYelpValue={truck.yelpWidgetId}
                    onSaved={(newGoogleId, newYelpId) => {
                      setTrucks(prev => prev.map(t => t.id === truck.id ? { 
                        ...t, 
                        reviewWidgetId: newGoogleId, 
                        googleWidgetId: newGoogleId,
                        yelpWidgetId: newYelpId 
                      } : t));
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center">
                <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center mx-auto mb-3 shadow-sm">
                  <Star className="h-6 w-6 text-slate-300" />
                </div>
                <p className="text-sm font-bold text-slate-900">No Food Trucks Registered</p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                  You need to register at least one food truck before you can configure review widgets.
                </p>
                <a 
                  href="/portal?tab=trucks" 
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors"
                >
                  Go to Truck Manager
                </a>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Module 3.5: Linked Square Merchant & Invoicing Gateway */}
      <section className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900">Square Merchant & Invoicing Gateway</h3>
                {userProfile?.squareConfig?.isConfigured ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Linked
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                    Sandbox Ready
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Connect your personal Square merchant credentials to collect catering deposits and sync invoices.
              </p>
            </div>
          </div>

          <a
            href="/portal?tab=square"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
          >
            Configure Square API
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>

        <div className="p-6 sm:p-7 bg-slate-50/50 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">Processing Environment</div>
            <div className="text-sm font-bold text-slate-800 mt-1 capitalize">
              {userProfile?.squareConfig?.environment || 'Sandbox (Simulation)'}
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">Merchant Business</div>
            <div className="text-sm font-bold text-slate-800 mt-1 truncate">
              {userProfile?.squareConfig?.nickname || displayName || 'Not specified'}
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">Access Token Status</div>
            <div className="text-sm font-bold font-mono text-indigo-600 mt-1">
              {userProfile?.squareConfig?.maskedToken || (userProfile?.squareConfig?.isConfigured ? 'sq0atp-••••••••' : 'Built-in Sandbox')}
            </div>
          </div>
        </div>
      </section>

      {/* Module 4: RBAC & Governance Architecture Specification */}
      <section className="bg-slate-50 border border-slate-200/90 rounded-2xl p-6 sm:p-7 space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
          <KeyRound className="h-5 w-5 text-indigo-600" />
          <span>Security Architecture & RBAC Interaction Reference</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
            <span className="font-bold text-emerald-800 uppercase tracking-wider text-[10px] block">
              Tier 3: Truck Owner (Self-Service)
            </span>
            <p className="text-slate-600">
              Can update personal metadata directly (Name, Phone, Profile Photo). Email changes mandate explicit re-authentication and dual-inbox email verification links.
            </p>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
            <span className="font-bold text-blue-800 uppercase tracking-wider text-[10px] block">
              Tier 2: Location Admin (Regional)
            </span>
            <p className="text-slate-600">
              Has zero access to truck owner personal profile records or credentials. Focused exclusively on parking locations, amenities, spot capacities, and compliance checks.
            </p>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
            <span className="font-bold text-purple-800 uppercase tracking-wider text-[10px] block">
              Tier 1: Master Site Admin (Governance)
            </span>
            <p className="text-slate-600">
              Can manage user roles, suspend compromised accounts, or trigger administrative password resets. <em>Never arbitrarily rewrites owner emails without verification.</em>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
