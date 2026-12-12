import React from 'react';
import { useAuth } from '../firebase';
import { CommunitySocialFeed } from '../components/social/CommunitySocialFeed';
import { useTrucks, useOwnerTrucks } from '../hooks/useFirestore';

export function CommunityFeedPage() {
  const { currentUser, isSuperAdmin } = useAuth();
  const { data: allTrucks } = useTrucks();
  const { data: ownerTrucks } = useOwnerTrucks(currentUser?.uid);

  const userTrucks = isSuperAdmin ? allTrucks : ownerTrucks;

  return (
    <div className="py-4">
      <CommunitySocialFeed userTrucks={userTrucks} />
    </div>
  );
}
