import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { SocketProvider } from './socket/SocketProvider';
import { SiteProvider } from './sites/SiteContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Entries from './pages/Entries';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<ProtectedRoute><SocketProvider><SiteProvider><Layout /></SiteProvider></SocketProvider></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="entries" element={<Entries />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
