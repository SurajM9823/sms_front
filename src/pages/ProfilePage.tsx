import React from 'react';
import {MapLink} from '../components/MapLink';
import {isLocationLabel} from '../utils/mapLocations';
import {useAuth} from '../context/AuthContext';

export function ProfilePage() {
  const {user} = useAuth();
  if (!user) return null;
  const fields = {
    Name: `${user.first_name} ${user.last_name}`.trim(), Username: user.username, Email: user.email,
    'User type': user.user_type.replaceAll('_', ' '), Role: user.role?.name,
    Organization: user.organization?.name, Branch: user.branch?.name,
    ...(user.employee ? {Designation: user.employee.designation.name, Phone: user.employee.phone,
      'Joining date': user.employee.joined_on, Address: user.employee.address} : {}),
  };
  return <section><h1 className="text-2xl font-semibold mb-2">My profile</h1>
    <p className="text-sm text-slate-500 mb-6">Your account details from the organization.</p>
    <dl className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 bg-white p-6 rounded-lg">
      {Object.entries(fields).map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500 mb-1">{label}</dt><dd className="text-sm break-words">{isLocationLabel(label)?<MapLink value={String(value||'')}/>:value || '-'}</dd></div>)}
    </dl>
  </section>;
}
