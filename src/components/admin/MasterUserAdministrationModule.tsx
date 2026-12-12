import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Truck as TruckIcon,
  MapPin,
  Users,
  Heart,
  Search,
  Edit2,
  Trash2,
  Ban,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  UserPlus,
  Crown,
  Mail,
  Phone,
  KeyRound,
  Download,
  X,
  Check,
  Database,
  Sliders,
  Sparkles,
  Lock,
  Unlock,
  ExternalLink,
  Copy,
  FileText
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../../firebase';
import {
  UserProfile,
  UserRole,
  UserAccountStatus,
  Truck,
  Location,
  FoodiePreferences
} from '../../types';
import { userService } from '../../services/userService';
import { truckService } from '../../services/truckService';

interface MasterUserAdministrationModuleProps {
  users: UserProfile[];
  trucks: Truck[];
  locations: Location[];
  currentUserUid?: string;
  currentUserEmail?: string;
  initialSearch?: string;
  onUsersChange: React.Dispatch<React.SetStateAction<UserProfile[]>>;
  onRefreshPlatformData: () => Promise<void>;
  onShowFeedback: (type: 'success' | 'error', message: string) => void;
}

const DIETARY_OPTIONS = [
  'Gluten-Free',
  'Vegetarian',
  'Vegan',
  'Halal',
  'Nut-Free',
  'Dairy-Free',
  'Kosher',
  'Keto / Low-Carb',
  'Pescatarian',
  'Shellfish-Free'
];

const CUISINE_OPTIONS = [
  'Mexican & Street Tacos',
  'Korean BBQ & Fusion',
  'Artisan Smash Burgers',
  'Wood-Fired Pizza',
  'Mediterranean & Gyros',
  'Boba & Artisan Teas',
  'Thai & Southeast Asian',
  'Texas BBQ & Smoked Meats',
  'Pacific Seafood & Poke',
  'Japanese Ramen & Katsu',
  'Indian & South Asian Curry',
  'Gourmet Pastries & Desserts'
];

type RoleFilterType = 'all' | 'foodie' | 'truck_owner' | 'location_admin' | 'super_admin';
type StatusFilterType = 'all' | 'active' | 'suspended' | 'pro' | 'needs_sync';
type SortOptionType = 'name_asc' | 'email_asc' | 'role_tier' | 'recent_login' | 'suspended_first';
type EditModalTab = 'identity' | 'rbac_status' | 'assignments' | 'foodie_prefs';

export const MasterUserAdministrationModule: React.FC<MasterUserAdministrationModuleProps> = ({
  users,
  trucks,
  locations,
  currentUserUid,
  currentUserEmail,
  initialSearch = '',
  onUsersChange,
  onRefreshPlatformData,
  onShowFeedback
}) => {
  // Search, Role Filter, Status Filter & Sort States
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [roleFilter, setRoleFilter] = useState<RoleFilterType>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterType>('all');
  const [sortBy, setSortBy] = useState<SortOptionType>('role_tier');

  // Inline Quick Actions State
  const [updatingRoleUid, setUpdatingRoleUid] = useState<string | null>(null);
  const [reconciling, setReconciling] = useState(false);

  // Full User Account Edit Modal State
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editModalTab, setEditModalTab] = useState<EditModalTab>('identity');
  const [savingUserEdit, setSavingUserEdit] = useState(false);
  const [sendingResetEmail, setSendingResetEmail] = useState(false);

  // Edit Form Fields
  const [editName, setEditName] = useState('');
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPhotoURL, setEditPhotoURL] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('foodie');
  const [editStatus, setEditStatus] = useState<UserAccountStatus>('active');
  const [editSuspensionReason, setEditSuspensionReason] = useState('');
  const [editIsPro, setEditIsPro] = useState(false);
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [editAssignedLocations, setEditAssignedLocations] = useState<string[]>([]);
  const [editOwnedTruckIds, setEditOwnedTruckIds] = useState<string[]>([]);

  // Edit Foodie Preferences Fields
  const [editNeighborhood, setEditNeighborhood] = useState('Downtown Bellevue');
  const [editBio, setEditBio] = useState('');
  const [editPricePref, setEditPricePref] = useState<'$' | '$$' | '$$$'>('$$');
  const [editDietary, setEditDietary] = useState<string[]>([]);
  const [editCuisines, setEditCuisines] = useState<string[]>([]);
  const [editArrivalAlerts, setEditArrivalAlerts] = useState(true);
  const [editCateringUpdates, setEditCateringUpdates] = useState(true);
  const [editWeeklyDigest, setEditWeeklyDigest] = useState(true);
  const [editPromotions, setEditPromotions] = useState(true);
  const [editSmsAlerts, setEditSmsAlerts] = useState(false);
  const [editPushNotifs, setEditPushNotifs] = useState(true);
  const [editProfileVisibility, setEditProfileVisibility] = useState<'public' | 'private'>('public');
  const [editShowFullNameReviews, setEditShowFullNameReviews] = useState(true);
  const [editAllowDirectMessages, setEditAllowDirectMessages] = useState(true);

  // Create New User Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createFirstName, setCreateFirstName] = useState('');
  const [createLastName, setCreateLastName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createRole, setCreateRole] = useState<UserRole>('foodie');
  const [createStatus, setCreateStatus] = useState<'active' | 'suspended' | 'pending'>('active');
  const [createIsPro, setCreateIsPro] = useState(false);
  const [createAdminNotes, setCreateAdminNotes] = useState('');
  const [createAssignedLocations, setCreateAssignedLocations] = useState<string[]>([]);

  // Suspend / Unsuspend Modal State
  const [suspendTargetUser, setSuspendTargetUser] = useState<UserProfile | null>(null);
  const [suspendReasonInput, setSuspendReasonInput] = useState('');
  const [processingSuspension, setProcessingSuspension] = useState(false);

  // Delete / Remove User Modal State
  const [deleteTargetUser, setDeleteTargetUser] = useState<UserProfile | null>(null);
  const [transferTrucksToUid, setTransferTrucksToUid] = useState('');
  const [transferLocationsToUid, setTransferLocationsToUid] = useState('');
  const [deletingUser, setDeletingUser] = useState(false);

  // Role & Status Counts
  const counts = useMemo(() => {
    const total = users.length;
    const foodies = users.filter(u => u.role === 'foodie').length;
    const truckOwners = users.filter(u => u.role === 'truck_owner').length;
    const locationAdmins = users.filter(u => u.role === 'location_admin').length;
    const superAdmins = users.filter(u => u.role === 'super_admin').length;
    const suspended = users.filter(u => u.isSuspended || u.status === 'suspended').length;
    const active = total - suspended;
    const proMembers = users.filter(u => u.isPro || u.isProMember).length;
    const needsSync = users.filter(u => u.needsMasterSync).length;

    return {
      total,
      foodies,
      truckOwners,
      locationAdmins,
      superAdmins,
      suspended,
      active,
      proMembers,
      needsSync
    };
  }, [users]);

  // Filtered and Sorted Users
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = users.filter(u => {
      // 1. Role Filter
      if (roleFilter !== 'all' && u.role !== roleFilter) {
        return false;
      }

      // 2. Status Filter
      const isSusp = u.isSuspended === true || u.status === 'suspended';
      if (statusFilter === 'active' && isSusp) return false;
      if (statusFilter === 'suspended' && !isSusp) return false;
      if (statusFilter === 'pro' && !(u.isPro || u.isProMember)) return false;
      if (statusFilter === 'needs_sync' && !u.needsMasterSync) return false;

      // 3. Search Query
      if (!q) return true;

      const userTrucks = trucks.filter(t => t.ownerId === u.uid);
      const userHubs = locations.filter(
        l =>
          (u.assignedLocations || []).includes(l.id) ||
          l.managerUserId === u.uid ||
          l.primaryManagerUid === u.uid
      );

      const searchableText = [
        u.name,
        u.firstName,
        u.lastName,
        u.email,
        u.phone,
        u.uid,
        u.role,
        u.adminNotes,
        u.foodiePreferences?.neighborhood,
        ...userTrucks.map(t => t.name),
        ...userHubs.map(l => l.name)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(q);
    });

    // Sort
    const rolePriority: Record<UserRole, number> = {
      super_admin: 1,
      location_admin: 2,
      truck_owner: 3,
      foodie: 4
    };

    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') {
        return (a.name || '').localeCompare(b.name || '');
      }
      if (sortBy === 'email_asc') {
        return (a.email || '').localeCompare(b.email || '');
      }
      if (sortBy === 'suspended_first') {
        const aSusp = a.isSuspended || a.status === 'suspended' ? 0 : 1;
        const bSusp = b.isSuspended || b.status === 'suspended' ? 0 : 1;
        if (aSusp !== bSusp) return aSusp - bSusp;
        return (a.name || '').localeCompare(b.name || '');
      }
      if (sortBy === 'recent_login') {
        const aTime = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
        const bTime = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
        if (bTime !== aTime) return bTime - aTime;
      }
      // Default: role_tier
      const pDiff = (rolePriority[a.role] || 99) - (rolePriority[b.role] || 99);
      if (pDiff !== 0) return pDiff;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [users, trucks, locations, searchQuery, roleFilter, statusFilter, sortBy]);

  // Open Full Edit Modal for a User
  const handleOpenEditModal = (user: UserProfile, initialTab: EditModalTab = 'identity') => {
    setEditingUser(user);
    setEditModalTab(initialTab);

    const nameParts = (user.name || '').trim().split(' ');
    setEditName(user.name || '');
    setEditFirstName(user.firstName || nameParts[0] || '');
    setEditLastName(user.lastName || nameParts.slice(1).join(' ') || '');
    setEditEmail(user.email || '');
    setEditPhone(user.phone || '');
    setEditPhotoURL(user.photoURL || '');
    setEditRole(user.role || 'foodie');
    setEditStatus(user.status || (user.isSuspended ? 'suspended' : 'active'));
    setEditSuspensionReason(user.suspensionReason || '');
    setEditIsPro(Boolean(user.isPro || user.isProMember));
    setEditAdminNotes(user.adminNotes || '');

    // Gather assigned locations
    const userHubIds = Array.from(
      new Set([
        ...(user.assignedLocations || []),
        ...locations
          .filter(l => l.managerUserId === user.uid || l.primaryManagerUid === user.uid)
          .map(l => l.id)
      ])
    );
    setEditAssignedLocations(userHubIds);

    // Gather owned trucks
    const ownedIds = trucks.filter(t => t.ownerId === user.uid).map(t => t.id);
    setEditOwnedTruckIds(ownedIds);

    // Foodie preferences
    const prefs = user.foodiePreferences || {};
    setEditNeighborhood(prefs.neighborhood || 'Downtown Bellevue');
    setEditBio(prefs.bio || '');
    setEditPricePref(prefs.pricePreference || '$$');
    setEditDietary(prefs.dietaryRestrictions || []);
    setEditCuisines(prefs.favoriteCuisines || []);
    setEditArrivalAlerts(prefs.emailNotifications?.arrivalAlerts ?? true);
    setEditCateringUpdates(prefs.emailNotifications?.cateringUpdates ?? true);
    setEditWeeklyDigest(prefs.emailNotifications?.weeklyScheduleDigest ?? true);
    setEditPromotions(prefs.emailNotifications?.promotionsAndDiscounts ?? true);
    setEditSmsAlerts(prefs.emailNotifications?.smsDispatchAlerts ?? false);
    setEditPushNotifs(prefs.emailNotifications?.pushNotifications ?? true);
    setEditProfileVisibility(prefs.privacySettings?.profileVisibility ?? 'public');
    setEditShowFullNameReviews(prefs.privacySettings?.showFullNameOnReviews ?? true);
    setEditAllowDirectMessages(prefs.privacySettings?.allowDirectMessages ?? true);
  };

  // Save Full User Account Edit
  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    setSavingUserEdit(true);
    try {
      const finalDisplayName =
        editName.trim() ||
        `${editFirstName.trim()} ${editLastName.trim()}`.trim() ||
        editEmail.split('@')[0] ||
        'Registered User';

      const isSusp = editStatus === 'suspended';

      const updatedFoodiePrefs: FoodiePreferences = {
        ...(editingUser.foodiePreferences || {}),
        neighborhood: editNeighborhood.trim() || 'Downtown Bellevue',
        bio: editBio.trim(),
        pricePreference: editPricePref,
        dietaryRestrictions: editDietary,
        favoriteCuisines: editCuisines,
        emailNotifications: {
          ...(editingUser.foodiePreferences?.emailNotifications || {}),
          arrivalAlerts: editArrivalAlerts,
          cateringUpdates: editCateringUpdates,
          weeklyScheduleDigest: editWeeklyDigest,
          promotionsAndDiscounts: editPromotions,
          smsDispatchAlerts: editSmsAlerts,
          pushNotifications: editPushNotifs
        },
        privacySettings: {
          ...(editingUser.foodiePreferences?.privacySettings || {}),
          profileVisibility: editProfileVisibility,
          showFullNameOnReviews: editShowFullNameReviews,
          allowDirectMessages: editAllowDirectMessages
        }
      };

      const updates: Partial<UserProfile> = {
        name: finalDisplayName,
        firstName: editFirstName.trim(),
        lastName: editLastName.trim(),
        email: editEmail.trim().toLowerCase(),
        phone: editPhone.trim(),
        photoURL: editPhotoURL.trim(),
        role: editRole,
        isAdmin: editRole === 'super_admin',
        status: editStatus,
        isSuspended: isSusp,
        suspensionReason: isSusp ? (editSuspensionReason.trim() || 'Suspended by Super Admin') : '',
        suspendedAt: isSusp ? (editingUser.suspendedAt || new Date().toISOString()) : '',
        suspendedBy: isSusp ? (currentUserEmail || 'Super Admin') : '',
        isPro: editIsPro,
        isProMember: editIsPro,
        adminNotes: editAdminNotes.trim(),
        assignedLocations: editAssignedLocations,
        foodiePreferences: updatedFoodiePrefs
      };

      await userService.updateUserAdmin(editingUser.uid, updates);

      // Update truck ownership changes if modified in the Assignments tab
      const previouslyOwnedIds = trucks.filter(t => t.ownerId === editingUser.uid).map(t => t.id);
      const newlyAssignedTrucks = editOwnedTruckIds.filter(id => !previouslyOwnedIds.includes(id));
      const unassignedTrucks = previouslyOwnedIds.filter(id => !editOwnedTruckIds.includes(id));

      for (const tId of newlyAssignedTrucks) {
        await truckService.updateTruck(tId, { ownerId: editingUser.uid });
      }
      for (const tId of unassignedTrucks) {
        await truckService.updateTruck(tId, { ownerId: currentUserUid || 'unassigned' });
      }

      onUsersChange(prev =>
        prev.map(u =>
          u.uid === editingUser.uid
            ? {
                ...u,
                ...updates,
                needsMasterSync: false,
                registrationSources: Array.from(new Set([...(u.registrationSources || []), 'owners']))
              }
            : u
        )
      );

      if (newlyAssignedTrucks.length > 0 || unassignedTrucks.length > 0) {
        await onRefreshPlatformData();
      }

      onShowFeedback('success', `Saved full account changes for ${finalDisplayName} (${updates.email}).`);
      setEditingUser(null);
    } catch (err: any) {
      console.error('Failed to save user account changes:', err);
      onShowFeedback('error', 'Failed to update user account: ' + (err.message || 'Permission denied'));
    } finally {
      setSavingUserEdit(false);
    }
  };

  // Inline Quick Role Change
  const handleQuickRoleChange = async (targetUser: UserProfile, newRole: UserRole) => {
    if (targetUser.role === newRole) return;
    setUpdatingRoleUid(targetUser.uid);
    try {
      await userService.updateUserRole(targetUser.uid, newRole, targetUser.assignedLocations || []);
      onUsersChange(prev =>
        prev.map(u =>
          u.uid === targetUser.uid
            ? { ...u, role: newRole, isAdmin: newRole === 'super_admin', needsMasterSync: false }
            : u
        )
      );
      onShowFeedback(
        'success',
        `Updated ${targetUser.email || targetUser.name} authorization tier to ${newRole.replace('_', ' ').toUpperCase()}.`
      );
    } catch (err: any) {
      console.error('Role update failed:', err);
      onShowFeedback('error', 'Role update failed: ' + (err.message || 'Unknown error'));
    } finally {
      setUpdatingRoleUid(null);
    }
  };

  // Reconcile Missing Users to Master Directory
  const handleReconcileMissingUsers = async () => {
    const unsynced = users.filter(u => u.needsMasterSync);
    if (unsynced.length === 0) {
      onShowFeedback('success', 'All registered users are already synchronized in the master directory.');
      return;
    }
    setReconciling(true);
    try {
      const count = await userService.reconcileMissingUsersToMasterDirectory(unsynced);
      onUsersChange(prev =>
        prev.map(u => ({
          ...u,
          needsMasterSync: false,
          registrationSources: Array.from(new Set([...(u.registrationSources || []), 'owners']))
        }))
      );
      onShowFeedback('success', `Successfully synchronized ${count} user account(s) into the master RBAC collection.`);
    } catch (err: any) {
      onShowFeedback('error', 'Reconciliation failed: ' + (err.message || 'Unknown error'));
    } finally {
      setReconciling(false);
    }
  };

  // Create New User Account
  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createEmail.trim()) {
      onShowFeedback('error', 'Email address is required to register a user.');
      return;
    }
    setCreatingUser(true);
    try {
      const fullName =
        createName.trim() ||
        `${createFirstName.trim()} ${createLastName.trim()}`.trim() ||
        createEmail.trim().split('@')[0];

      const created = await userService.createUserAccountByAdmin({
        email: createEmail.trim(),
        name: fullName,
        firstName: createFirstName.trim(),
        lastName: createLastName.trim(),
        phone: createPhone.trim(),
        role: createRole,
        status: createStatus,
        isPro: createIsPro,
        assignedLocations: createAssignedLocations,
        adminNotes: createAdminNotes.trim()
      });

      onUsersChange(prev => [created, ...prev]);
      onShowFeedback('success', `Registered new ${createRole.replace('_', ' ')} account for ${created.email}.`);
      setShowCreateModal(false);
      setCreateName('');
      setCreateFirstName('');
      setCreateLastName('');
      setCreateEmail('');
      setCreatePhone('');
      setCreateRole('foodie');
      setCreateStatus('active');
      setCreateIsPro(false);
      setCreateAdminNotes('');
      setCreateAssignedLocations([]);
    } catch (err: any) {
      onShowFeedback('error', 'Failed to create user account: ' + (err.message || 'Unknown error'));
    } finally {
      setCreatingUser(false);
    }
  };

  // Suspend or Reactivate User
  const handleConfirmSuspensionToggle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTargetUser) return;

    const currentlySuspended = suspendTargetUser.isSuspended === true || suspendTargetUser.status === 'suspended';
    const nextSuspend = !currentlySuspended;

    setProcessingSuspension(true);
    try {
      await userService.setUserSuspensionStatus(
        suspendTargetUser.uid,
        nextSuspend,
        suspendReasonInput,
        currentUserEmail || 'Super Admin'
      );

      onUsersChange(prev =>
        prev.map(u =>
          u.uid === suspendTargetUser.uid
            ? {
                ...u,
                status: nextSuspend ? 'suspended' : 'active',
                isSuspended: nextSuspend,
                suspensionReason: nextSuspend ? (suspendReasonInput.trim() || 'Suspended by Master Administrator') : '',
                suspendedAt: nextSuspend ? new Date().toISOString() : '',
                suspendedBy: nextSuspend ? (currentUserEmail || 'Super Admin') : '',
                needsMasterSync: false
              }
            : u
        )
      );

      onShowFeedback(
        'success',
        nextSuspend
          ? `Suspended user account ${suspendTargetUser.email || suspendTargetUser.name}.`
          : `Reactivated user account ${suspendTargetUser.email || suspendTargetUser.name}.`
      );
      setSuspendTargetUser(null);
      setSuspendReasonInput('');
    } catch (err: any) {
      onShowFeedback('error', 'Failed to update suspension status: ' + (err.message || 'Unknown error'));
    } finally {
      setProcessingSuspension(false);
    }
  };

  // Permanently Delete / Remove User
  const handleConfirmDeleteUser = async () => {
    if (!deleteTargetUser) return;
    setDeletingUser(true);
    try {
      const targetHubs = locations.filter(
        l =>
          l.managerUserId === deleteTargetUser.uid ||
          l.primaryManagerUid === deleteTargetUser.uid ||
          (deleteTargetUser.assignedLocations || []).includes(l.id)
      );

      if (targetHubs.length > 0) {
        await userService.deleteManagerAndTransferHubs(
          deleteTargetUser.uid,
          transferLocationsToUid || undefined
        );
      }

      await userService.deleteUserProfile(deleteTargetUser.uid, {
        email: deleteTargetUser.email,
        transferTrucksToUid: transferTrucksToUid || undefined,
        transferLocationsToUid: transferLocationsToUid || undefined
      });

      onUsersChange(prev => prev.filter(u => u.uid !== deleteTargetUser.uid));
      if (transferTrucksToUid || transferLocationsToUid) {
        await onRefreshPlatformData();
      }

      onShowFeedback(
        'success',
        `Permanently deleted user account "${deleteTargetUser.name}" (${deleteTargetUser.email || deleteTargetUser.uid}).`
      );
      setDeleteTargetUser(null);
      setTransferTrucksToUid('');
      setTransferLocationsToUid('');
    } catch (err: any) {
      onShowFeedback('error', 'Failed to delete user account: ' + (err.message || 'Permission denied'));
    } finally {
      setDeletingUser(false);
    }
  };

  // Send Password Reset Link
  const handleSendPasswordReset = async (emailAddr: string) => {
    if (!emailAddr || !emailAddr.includes('@')) {
      onShowFeedback('error', 'User does not have a valid email address for password reset.');
      return;
    }
    setSendingResetEmail(true);
    try {
      await sendPasswordResetEmail(auth, emailAddr.trim().toLowerCase());
      onShowFeedback('success', `Password reset email dispatched to ${emailAddr}.`);
    } catch (err: any) {
      onShowFeedback('error', 'Could not send reset email: ' + (err.message || 'Check Firebase Auth configuration'));
    } finally {
      setSendingResetEmail(false);
    }
  };

  // Export Filtered Users to CSV
  const handleExportCsv = () => {
    const headers = [
      'UID',
      'Name',
      'First Name',
      'Last Name',
      'Email',
      'Phone',
      'Role',
      'Account Status',
      'PRO Member',
      'Associated Trucks',
      'Assigned Hubs',
      'Foodie Neighborhood',
      'Registration Sources'
    ];

    const rows = filteredUsers.map(u => {
      const userTrucks = trucks.filter(t => t.ownerId === u.uid).map(t => t.name).join(' | ');
      const userHubs = locations
        .filter(l => (u.assignedLocations || []).includes(l.id) || l.managerUserId === u.uid)
        .map(l => l.name)
        .join(' | ');
      return [
        u.uid,
        u.name || '',
        u.firstName || '',
        u.lastName || '',
        u.email || '',
        u.phone || '',
        u.role,
        u.isSuspended || u.status === 'suspended' ? 'suspended' : (u.status || 'active'),
        u.isPro || u.isProMember ? 'YES' : 'NO',
        userTrucks,
        userHubs,
        u.foodiePreferences?.neighborhood || '',
        (u.registrationSources || []).join('+')
      ].map(cell => `"${String(cell).replace(/"/g, '""')}"`);
    });

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `bellevue_master_users_${roleFilter}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Module Banner & Master Actions */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                <Users className="w-3.5 h-3.5" />
                Unified Multi-Collection User Registry
              </span>
              {counts.needsSync > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  <Database className="w-3 h-3" />
                  {counts.needsSync} Discovered Account{counts.needsSync === 1 ? '' : 's'} Ready to Sync
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Master User Administration &amp; RBAC Matrix
            </h2>
            <p className="text-xs text-slate-500 max-w-3xl">
              Aggregates all registered accounts across <code className="font-mono text-slate-700 bg-slate-100 px-1 py-0.5 rounded">owners</code>, <code className="font-mono text-slate-700 bg-slate-100 px-1 py-0.5 rounded">users</code>, <code className="font-mono text-slate-700 bg-slate-100 px-1 py-0.5 rounded">login_history</code>, <code className="font-mono text-slate-700 bg-slate-100 px-1 py-0.5 rounded">foodie_subscribers</code>, <code className="font-mono text-slate-700 bg-slate-100 px-1 py-0.5 rounded">truckSubscriptions</code>, and <code className="font-mono text-slate-700 bg-slate-100 px-1 py-0.5 rounded">userFavorites</code> so zero registered Foodies, Truck Owners, or Location Managers are missed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {counts.needsSync > 0 && (
              <button
                type="button"
                onClick={handleReconcileMissingUsers}
                disabled={reconciling}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reconciling ? 'animate-spin' : ''}`} />
                <span>Sync {counts.needsSync} Discovered Users</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Register New User</span>
            </button>
          </div>
        </div>

        {/* Filter Users by Type (Interactive Role Breakdown Cards) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
              roleFilter === 'all'
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : 'bg-slate-50/80 hover:bg-slate-100/80 text-slate-800 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${roleFilter === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
                All Users
              </span>
              <Users className={`w-4 h-4 ${roleFilter === 'all' ? 'text-indigo-400' : 'text-slate-400'}`} />
            </div>
            <div className="text-2xl font-black mt-1">{counts.total}</div>
            <div className={`text-[11px] mt-0.5 ${roleFilter === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
              {counts.active} active • {counts.suspended} suspended
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRoleFilter('foodie')}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
              roleFilter === 'foodie'
                ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                : 'bg-amber-50/50 hover:bg-amber-50 text-slate-800 border-amber-200/80'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${roleFilter === 'foodie' ? 'text-slate-900' : 'text-amber-800'}`}>
                Foodies &amp; Diners
              </span>
              <Heart className={`w-4 h-4 ${roleFilter === 'foodie' ? 'text-slate-950' : 'text-amber-600'}`} />
            </div>
            <div className="text-2xl font-black mt-1">{counts.foodies}</div>
            <div className={`text-[11px] mt-0.5 ${roleFilter === 'foodie' ? 'text-slate-900/80' : 'text-amber-800/80'}`}>
              Consumer &amp; VIP subscribers
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRoleFilter('truck_owner')}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
              roleFilter === 'truck_owner'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-emerald-50/50 hover:bg-emerald-50 text-slate-800 border-emerald-200/80'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${roleFilter === 'truck_owner' ? 'text-emerald-100' : 'text-emerald-800'}`}>
                Truck Owners
              </span>
              <TruckIcon className={`w-4 h-4 ${roleFilter === 'truck_owner' ? 'text-white' : 'text-emerald-600'}`} />
            </div>
            <div className="text-2xl font-black mt-1">{counts.truckOwners}</div>
            <div className={`text-[11px] mt-0.5 ${roleFilter === 'truck_owner' ? 'text-emerald-100' : 'text-emerald-800/80'}`}>
              Mobile kitchen operators
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRoleFilter('location_admin')}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
              roleFilter === 'location_admin'
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-blue-50/50 hover:bg-blue-50 text-slate-800 border-blue-200/80'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${roleFilter === 'location_admin' ? 'text-blue-100' : 'text-blue-800'}`}>
                Location Admins
              </span>
              <MapPin className={`w-4 h-4 ${roleFilter === 'location_admin' ? 'text-white' : 'text-blue-600'}`} />
            </div>
            <div className="text-2xl font-black mt-1">{counts.locationAdmins}</div>
            <div className={`text-[11px] mt-0.5 ${roleFilter === 'location_admin' ? 'text-blue-100' : 'text-blue-800/80'}`}>
              Regional hub &amp; site hosts
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRoleFilter('super_admin')}
            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
              roleFilter === 'super_admin'
                ? 'bg-purple-700 text-white border-purple-700 shadow-sm'
                : 'bg-purple-50/50 hover:bg-purple-50 text-slate-800 border-purple-200/80'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${roleFilter === 'super_admin' ? 'text-purple-100' : 'text-purple-800'}`}>
                Master Admins
              </span>
              <ShieldCheck className={`w-4 h-4 ${roleFilter === 'super_admin' ? 'text-white' : 'text-purple-600'}`} />
            </div>
            <div className="text-2xl font-black mt-1">{counts.superAdmins}</div>
            <div className={`text-[11px] mt-0.5 ${roleFilter === 'super_admin' ? 'text-purple-100' : 'text-purple-800/80'}`}>
              Tier 1 platform control
            </div>
          </button>
        </div>

        {/* Search, Status Filter Pills & Sort Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          {/* Search Bar */}
          <div className="relative flex-1 max-w-lg">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, phone, UID, truck, hub, or neighborhood..."
              className="w-full pl-10 pr-9 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Secondary Status Filter Pills & Sort */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  statusFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({counts.total})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  statusFilter === 'active' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Active ({counts.active})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('suspended')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  statusFilter === 'suspended' ? 'bg-rose-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Suspended ({counts.suspended})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('pro')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  statusFilter === 'pro' ? 'bg-amber-500 text-slate-950 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                PRO ({counts.proMembers})
              </button>
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOptionType)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="role_tier">Sort: Authorization Tier</option>
              <option value="name_asc">Sort: Name (A–Z)</option>
              <option value="email_asc">Sort: Email (A–Z)</option>
              <option value="recent_login">Sort: Recent Activity</option>
              <option value="suspended_first">Sort: Suspended First</option>
            </select>
          </div>
        </div>
      </div>

      {/* Master User Directory Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-6 py-3.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-700">
            Showing <span className="text-indigo-600">{filteredUsers.length}</span> of{' '}
            <span className="text-slate-900">{users.length}</span> registered user accounts
            {roleFilter !== 'all' && (
              <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[11px]">
                Filter: {roleFilter.replace('_', ' ').toUpperCase()}
                <button onClick={() => setRoleFilter('all')} className="hover:text-indigo-950 ml-1 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
          <div className="text-[11px] font-medium text-slate-500">
            Click <strong>Edit Account</strong> on any user to modify profile details, permissions, linked trucks/hubs, or foodie settings.
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-base font-bold text-slate-800">No Matching Users Found</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              No registered user accounts match your current filter or search criteria. Try clearing your search or switching the user type filter above.
            </p>
            {(roleFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setRoleFilter('all');
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">User Identity &amp; Contact</th>
                  <th className="px-5 py-3.5">Account Type &amp; Status</th>
                  <th className="px-5 py-3.5">Linked Trucks / Hubs / Preferences</th>
                  <th className="px-5 py-3.5">Quick Role Tier</th>
                  <th className="px-5 py-3.5 text-right">Master Account Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredUsers.map((user) => {
                  const ownedTrucks = trucks.filter(t => t.ownerId === user.uid);
                  const managedHubs = locations.filter(
                    l =>
                      (user.assignedLocations || []).includes(l.id) ||
                      l.managerUserId === user.uid ||
                      l.primaryManagerUid === user.uid
                  );
                  const isCurrentUser = user.uid === currentUserUid;
                  const isSuspended = user.isSuspended === true || user.status === 'suspended';

                  return (
                    <tr
                      key={user.uid}
                      className={`transition-colors ${
                        isSuspended ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Column 1: User Identity & Contact */}
                      <td className="px-5 py-4">
                        <div className="flex items-start gap-3">
                          {user.photoURL ? (
                            <img
                              src={user.photoURL}
                              alt={user.name}
                              className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 border ${
                                isSuspended
                                  ? 'bg-rose-100 text-rose-700 border-rose-200'
                                  : user.role === 'super_admin'
                                  ? 'bg-purple-100 text-purple-700 border-purple-200'
                                  : user.role === 'location_admin'
                                  ? 'bg-blue-100 text-blue-700 border-blue-200'
                                  : user.role === 'truck_owner'
                                  ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-100 text-amber-800 border-amber-200'
                              }`}
                            >
                              {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                            </div>
                          )}

                          <div className="space-y-0.5 min-w-0">
                            <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                              <span className="truncate">{user.name || 'Unnamed User'}</span>
                              {isCurrentUser && (
                                <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded">
                                  You
                                </span>
                              )}
                              {(user.isPro || user.isProMember) && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] uppercase font-bold px-1.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded">
                                  <Crown className="w-2.5 h-2.5 text-amber-600" /> PRO
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-slate-600 flex items-center gap-1.5 truncate">
                              <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{user.email || 'No email on file'}</span>
                            </div>

                            {user.phone && (
                              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{user.phone}</span>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <span className="text-[10px] text-slate-400 font-mono">
                                UID: {user.uid.length > 20 ? `${user.uid.slice(0, 18)}…` : user.uid}
                              </span>
                              {(user.registrationSources || []).map(src => (
                                <span
                                  key={src}
                                  className="text-[9px] font-semibold uppercase px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded border border-slate-200"
                                >
                                  {src}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Column 2: Account Type & Status */}
                      <td className="px-5 py-4">
                        <div className="space-y-1.5">
                          <div>
                            {user.role === 'super_admin' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Master Site Admin
                              </span>
                            ) : user.role === 'location_admin' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                <MapPin className="h-3.5 w-3.5" />
                                Location Admin
                              </span>
                            ) : user.role === 'foodie' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <Heart className="h-3.5 w-3.5" />
                                Foodie / Diner
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <TruckIcon className="h-3.5 w-3.5" />
                                Food Truck Owner
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {isSuspended ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                <Ban className="w-3 h-3" />
                                Suspended
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                Active
                              </span>
                            )}

                            {user.needsMasterSync && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                Discovered
                              </span>
                            )}
                          </div>

                          {isSuspended && user.suspensionReason && (
                            <div className="text-[11px] text-rose-700 font-medium max-w-[200px] truncate" title={user.suspensionReason}>
                              Reason: {user.suspensionReason}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Column 3: Associated Trucks / Hubs / Foodie Details */}
                      <td className="px-5 py-4">
                        <div className="space-y-1.5 max-w-xs">
                          {ownedTrucks.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {ownedTrucks.map(t => (
                                <span
                                  key={t.id}
                                  className="inline-flex items-center gap-1 text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md font-semibold"
                                >
                                  <TruckIcon className="w-3 h-3 text-emerald-600" />
                                  {t.name}
                                </span>
                              ))}
                            </div>
                          )}

                          {managedHubs.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {managedHubs.map(h => (
                                <span
                                  key={h.id}
                                  className="inline-flex items-center gap-1 text-[11px] bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md font-semibold"
                                >
                                  <MapPin className="w-3 h-3 text-blue-600" />
                                  {h.name}
                                </span>
                              ))}
                            </div>
                          )}

                          {user.foodiePreferences?.neighborhood && (
                            <div className="text-xs text-slate-600 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-amber-500 shrink-0" />
                              <span>Neighborhood: <strong>{user.foodiePreferences.neighborhood}</strong></span>
                            </div>
                          )}

                          {user.foodiePreferences?.dietaryRestrictions &&
                            user.foodiePreferences.dietaryRestrictions.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {user.foodiePreferences.dietaryRestrictions.slice(0, 3).map(d => (
                                  <span
                                    key={d}
                                    className="text-[10px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.2 rounded"
                                  >
                                    {d}
                                  </span>
                                ))}
                              </div>
                            )}

                          {user.adminNotes && (
                            <div className="text-[11px] text-indigo-700 bg-indigo-50/70 border border-indigo-100 px-2 py-1 rounded-md line-clamp-1">
                              Note: {user.adminNotes}
                            </div>
                          )}

                          {ownedTrucks.length === 0 &&
                            managedHubs.length === 0 &&
                            !user.foodiePreferences?.neighborhood &&
                            !user.adminNotes && (
                              <span className="text-xs text-slate-400 italic">
                                {user.role === 'foodie' ? 'Standard Foodie Member' : 'No linked assets'}
                              </span>
                            )}
                        </div>
                      </td>

                      {/* Column 4: Quick Role Reassignment */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <select
                            value={user.role}
                            disabled={updatingRoleUid === user.uid}
                            onChange={(e) => handleQuickRoleChange(user, e.target.value as UserRole)}
                            className="text-xs font-semibold bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                          >
                            <option value="foodie">Foodie / Diner</option>
                            <option value="truck_owner">Food Truck Owner</option>
                            <option value="location_admin">Location Admin</option>
                            <option value="super_admin">Master Site Admin</option>
                          </select>

                          {updatingRoleUid === user.uid && (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-600 shrink-0" />
                          )}
                        </div>
                      </td>

                      {/* Column 5: Master Account Actions (Edit, Suspend, Delete) */}
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(user, 'identity')}
                            className="px-2.5 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer"
                            title="Edit all aspects of user account"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit Account</span>
                          </button>

                          <button
                            type="button"
                            disabled={isCurrentUser}
                            onClick={() => {
                              setSuspendTargetUser(user);
                              setSuspendReasonInput(user.suspensionReason || '');
                            }}
                            className={`px-2.5 py-1.5 text-xs font-bold rounded-lg border transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              isSuspended
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                                : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border-amber-200'
                            }`}
                            title={isSuspended ? 'Reactivate suspended user' : 'Suspend user account'}
                          >
                            {isSuspended ? (
                              <>
                                <Unlock className="w-3.5 h-3.5" />
                                <span>Unsuspend</span>
                              </>
                            ) : (
                              <>
                                <Ban className="w-3.5 h-3.5" />
                                <span>Suspend</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isCurrentUser}
                            onClick={() => {
                              setDeleteTargetUser(user);
                              setTransferTrucksToUid('');
                              setTransferLocationsToUid('');
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Delete or remove user account"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* MODAL 1: COMPREHENSIVE MULTI-TAB USER ACCOUNT EDITOR                */}
      {/* =================================================================== */}
      {editingUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center font-black text-base shrink-0">
                  {(editName || editEmail || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold truncate">
                    Edit User Account: {editingUser.name || editingUser.email}
                  </h3>
                  <div className="text-[11px] text-slate-300 font-mono truncate">
                    UID: {editingUser.uid} • Role: {editRole.replace('_', ' ').toUpperCase()}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sub-navigation Tabs */}
            <div className="px-6 pt-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditModalTab('identity')}
                className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
                  editModalTab === 'identity'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                1. Identity &amp; Contact
              </button>
              <button
                type="button"
                onClick={() => setEditModalTab('rbac_status')}
                className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
                  editModalTab === 'rbac_status'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                2. RBAC Role, Status &amp; Security
              </button>
              <button
                type="button"
                onClick={() => setEditModalTab('assignments')}
                className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
                  editModalTab === 'assignments'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                3. Linked Trucks ({editOwnedTruckIds.length}) &amp; Hubs ({editAssignedLocations.length})
              </button>
              <button
                type="button"
                onClick={() => setEditModalTab('foodie_prefs')}
                className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
                  editModalTab === 'foodie_prefs'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                4. Foodie Preferences &amp; Notifications
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSaveUserEdit} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* TAB 1: IDENTITY & CONTACT */}
              {editModalTab === 'identity' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Full Display Name *
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        required
                        placeholder="e.g. Alex Rivera"
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        First Name
                      </label>
                      <input
                        type="text"
                        value={editFirstName}
                        onChange={(e) => setEditFirstName(e.target.value)}
                        placeholder="First name"
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Last Name
                      </label>
                      <input
                        type="text"
                        value={editLastName}
                        onChange={(e) => setEditLastName(e.target.value)}
                        placeholder="Last name"
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        required
                        placeholder="user@example.com"
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Phone Number
                      </label>
                      <input
                        type="text"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="(425) 555-0199"
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Profile Photo / Avatar URL
                      </label>
                      <input
                        type="url"
                        value={editPhotoURL}
                        onChange={(e) => setEditPhotoURL(e.target.value)}
                        placeholder="https://images.unsplash.com/..."
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Internal Master Admin Notes
                      </label>
                      <textarea
                        rows={3}
                        value={editAdminNotes}
                        onChange={(e) => setEditAdminNotes(e.target.value)}
                        placeholder="Add internal administrative notes, compliance verifications, or account history..."
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: RBAC ROLE, STATUS & SECURITY */}
              {editModalTab === 'rbac_status' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Authorization Tier (RBAC Role)
                      </label>
                      <select
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value as UserRole)}
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="foodie">Foodie / Diner (Consumer)</option>
                        <option value="truck_owner">Food Truck Owner (Vendor)</option>
                        <option value="location_admin">Location Admin (Property Host)</option>
                        <option value="super_admin">Master Site Admin (Super Admin)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Account Access Status
                      </label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as UserAccountStatus)}
                        className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="active">Active (Full Access)</option>
                        <option value="suspended">Suspended (Access Blocked)</option>
                        <option value="pending">Pending Verification</option>
                      </select>
                    </div>
                  </div>

                  {editStatus === 'suspended' && (
                    <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
                      <label className="block text-xs font-bold text-rose-900">
                        Suspension Reason (Displayed to User on Login)
                      </label>
                      <input
                        type="text"
                        value={editSuspensionReason}
                        onChange={(e) => setEditSuspensionReason(e.target.value)}
                        placeholder="e.g. Permit verification required / Terms of service violation"
                        className="w-full px-3.5 py-2 bg-white border border-rose-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                  )}

                  {/* PRO Membership Toggle */}
                  <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Crown className="w-4 h-4 text-amber-600" />
                        <span>PRO Membership Subscription Status</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Grants access to PRO vendor tools, priority catering dispatch, and QR studio features.
                      </p>
                    </div>
                    <label className="inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editIsPro}
                        onChange={(e) => setEditIsPro(e.target.checked)}
                        className="w-5 h-5 rounded text-amber-600 focus:ring-amber-500"
                      />
                      <span className="ml-2 text-xs font-bold text-slate-800">
                        {editIsPro ? 'PRO Active' : 'Standard'}
                      </span>
                    </label>
                  </div>

                  {/* Password Reset Dispatch */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <KeyRound className="w-4 h-4 text-indigo-600" />
                        <span>Firebase Authentication Password Reset</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Send an official password reset email link to <strong>{editEmail || editingUser.email}</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={sendingResetEmail || !editEmail}
                      onClick={() => handleSendPasswordReset(editEmail)}
                      className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {sendingResetEmail ? 'Sending...' : 'Send Password Reset Email'}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: LINKED TRUCKS & REGIONAL HUB ASSIGNMENTS */}
              {editModalTab === 'assignments' && (
                <div className="space-y-5">
                  {/* Associated Food Trucks */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                      Owned Food Trucks ({editOwnedTruckIds.length} assigned)
                    </label>
                    <p className="text-xs text-slate-500">
                      Check any food truck below to assign ownership to this user account.
                    </p>
                    <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {trucks.map(truck => {
                        const isChecked = editOwnedTruckIds.includes(truck.id);
                        return (
                          <label
                            key={truck.id}
                            className={`flex items-center justify-between px-4 py-2.5 text-xs cursor-pointer transition-colors ${
                              isChecked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setEditOwnedTruckIds(prev => [...prev, truck.id]);
                                  } else {
                                    setEditOwnedTruckIds(prev => prev.filter(id => id !== truck.id));
                                  }
                                }}
                                className="rounded text-emerald-600 focus:ring-emerald-500"
                              />
                              <span className="font-bold text-slate-900">{truck.name}</span>
                              <span className="text-slate-500">({truck.cuisine})</span>
                            </div>
                            <span className="text-[11px] text-slate-400 font-mono">
                              Owner: {truck.ownerId === editingUser.uid ? 'This User' : truck.ownerId.slice(0, 10)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Assigned Regional Hubs / Locations */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                      Assigned Regional Hubs &amp; Properties ({editAssignedLocations.length} assigned)
                    </label>
                    <p className="text-xs text-slate-500">
                      Assign regional hubs for Location Admins to manage parking spots, shifts, and compliance.
                    </p>
                    <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {locations.map(loc => {
                        const isChecked = editAssignedLocations.includes(loc.id);
                        return (
                          <label
                            key={loc.id}
                            className={`flex items-center justify-between px-4 py-2.5 text-xs cursor-pointer transition-colors ${
                              isChecked ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setEditAssignedLocations(prev => [...prev, loc.id]);
                                  } else {
                                    setEditAssignedLocations(prev => prev.filter(id => id !== loc.id));
                                  }
                                }}
                                className="rounded text-blue-600 focus:ring-blue-500"
                              />
                              <span className="font-bold text-slate-900">{loc.name}</span>
                              <span className="text-slate-500 truncate max-w-[200px]">{loc.address}</span>
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {loc.zone || loc.city || 'Bellevue'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: FOODIE PREFERENCES & NOTIFICATIONS */}
              {editModalTab === 'foodie_prefs' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Primary Neighborhood / Hub Zone
                      </label>
                      <input
                        type="text"
                        value={editNeighborhood}
                        onChange={(e) => setEditNeighborhood(e.target.value)}
                        placeholder="e.g. Downtown Bellevue, Spring District, Redmond"
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Price Tier Preference
                      </label>
                      <select
                        value={editPricePref}
                        onChange={(e) => setEditPricePref(e.target.value as '$' | '$$' | '$$$')}
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="$">$ (Quick Bites)</option>
                        <option value="$$">$$ (Standard Artisan)</option>
                        <option value="$$$">$$$ (Specialty / Catering)</option>
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Foodie Bio / Profile Tagline
                      </label>
                      <input
                        type="text"
                        value={editBio}
                        onChange={(e) => setEditBio(e.target.value)}
                        placeholder="e.g. Eastside taco enthusiast & lunch explorer"
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Dietary Restrictions */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      Dietary Restrictions &amp; Allergens
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {DIETARY_OPTIONS.map(item => {
                        const active = editDietary.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() =>
                              setEditDietary(prev =>
                                prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-amber-500 text-slate-950 border-amber-500'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Favorite Cuisines */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      Favorite Cuisines
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {CUISINE_OPTIONS.map(cuisine => {
                        const active = editCuisines.includes(cuisine);
                        return (
                          <button
                            key={cuisine}
                            type="button"
                            onClick={() =>
                              setEditCuisines(prev =>
                                prev.includes(cuisine) ? prev.filter(x => x !== cuisine) : [...prev, cuisine]
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {cuisine}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Notification & Privacy Checkboxes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editArrivalAlerts}
                        onChange={(e) => setEditArrivalAlerts(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <span>Truck Arrival Email Alerts</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editWeeklyDigest}
                        onChange={(e) => setEditWeeklyDigest(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <span>Weekly Schedule Digest</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editPromotions}
                        onChange={(e) => setEditPromotions(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <span>Promotions &amp; VIP Discounts</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editSmsAlerts}
                        onChange={(e) => setEditSmsAlerts(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <span>SMS Dispatch Alerts</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editShowFullNameReviews}
                        onChange={(e) => setEditShowFullNameReviews(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <span>Show Name on Public Reviews</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editAllowDirectMessages}
                        onChange={(e) => setEditAllowDirectMessages(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <span>Allow Direct Concierge Messages</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Modal Footer */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {editingUser.uid !== currentUserUid && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = editingUser;
                        setEditingUser(null);
                        setDeleteTargetUser(target);
                      }}
                      className="px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete User</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingUserEdit}
                    className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {savingUserEdit && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save All Account Changes</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: CREATE / REGISTER NEW USER ACCOUNT                         */}
      {/* =================================================================== */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-indigo-600" />
                <span>Register User in Master Directory</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUserSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="e.g. Jordan Taylor"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    placeholder="jordan@example.com"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={createPhone}
                    onChange={(e) => setCreatePhone(e.target.value)}
                    placeholder="(425) 555-0142"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    User Role / Type
                  </label>
                  <select
                    value={createRole}
                    onChange={(e) => setCreateRole(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="foodie">Foodie / Diner</option>
                    <option value="truck_owner">Food Truck Owner</option>
                    <option value="location_admin">Location Admin</option>
                    <option value="super_admin">Master Site Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={createStatus}
                    onChange={(e) => setCreateStatus(e.target.value as any)}
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createIsPro}
                      onChange={(e) => setCreateIsPro(e.target.checked)}
                      className="rounded text-amber-600"
                    />
                    <span>Enable PRO Membership Status</span>
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Admin Notes
                  </label>
                  <input
                    type="text"
                    value={createAdminNotes}
                    onChange={(e) => setCreateAdminNotes(e.target.value)}
                    placeholder="Optional onboarding or account notes..."
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {creatingUser && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create User Account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 3: SUSPEND / REACTIVATE USER ACCOUNT                          */}
      {/* =================================================================== */}
      {suspendTargetUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                {suspendTargetUser.isSuspended || suspendTargetUser.status === 'suspended' ? (
                  <>
                    <Unlock className="w-5 h-5 text-emerald-600" />
                    <span>Reactivate User Account</span>
                  </>
                ) : (
                  <>
                    <Ban className="w-5 h-5 text-amber-600" />
                    <span>Suspend User Account</span>
                  </>
                )}
              </h3>
              <button
                type="button"
                onClick={() => setSuspendTargetUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSuspensionToggle} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                {suspendTargetUser.isSuspended || suspendTargetUser.status === 'suspended' ? (
                  <>
                    Restore full active platform access for{' '}
                    <strong className="text-slate-900">{suspendTargetUser.name}</strong> (
                    {suspendTargetUser.email || suspendTargetUser.uid})?
                  </>
                ) : (
                  <>
                    Suspending <strong className="text-slate-900">{suspendTargetUser.name}</strong> (
                    {suspendTargetUser.email || suspendTargetUser.uid}) will immediately block their access to protected portals while preserving their historical records.
                  </>
                )}
              </p>

              {!(suspendTargetUser.isSuspended || suspendTargetUser.status === 'suspended') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Suspension Reason
                  </label>
                  <input
                    type="text"
                    value={suspendReasonInput}
                    onChange={(e) => setSuspendReasonInput(e.target.value)}
                    placeholder="e.g. Account under administrative review"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSuspendTargetUser(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingSuspension}
                  className={`px-4 py-2 text-xs font-bold text-white rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    suspendTargetUser.isSuspended || suspendTargetUser.status === 'suspended'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {processingSuspension && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {suspendTargetUser.isSuspended || suspendTargetUser.status === 'suspended'
                      ? 'Confirm Reactivation'
                      : 'Confirm Suspension'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 4: DELETE / REMOVE USER CONFIRMATION & ASSET TRANSFER         */}
      {/* =================================================================== */}
      {deleteTargetUser && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 bg-rose-50 border border-rose-100 rounded-full flex items-center justify-center text-rose-600 mx-auto">
              <Trash2 className="h-6 w-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-extrabold text-slate-900">
                Permanently Delete / Remove User
              </h3>
              <p className="text-xs text-slate-500">
                You are removing <strong className="text-slate-900">{deleteTargetUser.name}</strong> (
                {deleteTargetUser.email || deleteTargetUser.uid}) from the platform directory.
              </p>
            </div>

            {/* Optional Reassignment if user owns trucks or manages hubs */}
            {trucks.some(t => t.ownerId === deleteTargetUser.uid) && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Transfer Owned Food Trucks To (Optional):
                </label>
                <select
                  value={transferTrucksToUid}
                  onChange={(e) => setTransferTrucksToUid(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                >
                  <option value="">Leave current / Unassigned</option>
                  {users
                    .filter(u => u.uid !== deleteTargetUser.uid)
                    .map(u => (
                      <option key={u.uid} value={u.uid}>
                        {u.name} ({u.email}) - {u.role}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {locations.some(
              l =>
                l.managerUserId === deleteTargetUser.uid ||
                l.primaryManagerUid === deleteTargetUser.uid ||
                (deleteTargetUser.assignedLocations || []).includes(l.id)
            ) && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Transfer Managed Regional Hubs To (Optional):
                </label>
                <select
                  value={transferLocationsToUid}
                  onChange={(e) => setTransferLocationsToUid(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                >
                  <option value="">Unassign hub manager</option>
                  {users
                    .filter(u => u.uid !== deleteTargetUser.uid)
                    .map(u => (
                      <option key={u.uid} value={u.uid}>
                        {u.name} ({u.email}) - {u.role}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteUser}
                disabled={deletingUser}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deletingUser && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                <span>Yes, Delete User Account</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
