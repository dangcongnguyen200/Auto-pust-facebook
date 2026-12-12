import { useEffect, useState } from 'react';

export const useTeam = () => {
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMembers = async () => {
      const token = localStorage.getItem('accessToken');
      if (!token) {
        setMembers([]);
        setLoading(false);
        return;
      }

      try {
        const response = await fetch('/api/team', {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (response.ok) {
          const data = await response.json();
          setMembers(data);
        }
      } catch (err) {
        console.error('Failed to fetch team members', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMembers();
  }, []);

  const inviteMember = async (email: string, role: 'ADMIN' | 'EDITOR' | 'VIEWER') => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;

    try {
      await fetch('/api/team/invite', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, role }),
      });
    } catch (err) {
      console.error('Failed to invite member', err);
    }
  };

  const changeRole = async (membershipId: string, role: 'ADMIN' | 'EDITOR' | 'VIEWER') => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;

    try {
      await fetch(`/api/team/members/${membershipId}/role`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role }),
      });
    } catch (err) {
      console.error('Failed to change role', err);
    }
  };

  const removeMember = async (membershipId: string) => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;

    try {
      await fetch(`/api/team/${membershipId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (err) {
      console.error('Failed to remove member', err);
    }
  };

  const suspendMember = async (membershipId: string) => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;

    try {
      await fetch(`/api/team/${membershipId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (err) {
      console.error('Failed to suspend member', err);
    }
  };

  const activateMember = async (membershipId: string) => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;

    try {
      await fetch(`/api/team/${membershipId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (err) {
      console.error('Failed to activate member', err);
    }
  };

  return {
    members,
    loading,
    inviteMember,
    changeRole,
    removeMember,
    suspendMember,
    activateMember,
  };
};