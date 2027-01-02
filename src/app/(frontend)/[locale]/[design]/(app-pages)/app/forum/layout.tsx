import { LoginGate } from '@/components/login/login-gate';
import type React from 'react';

const ForumLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <LoginGate page="forum">{children}</LoginGate>
);

export default ForumLayout;
