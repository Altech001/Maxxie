import React from 'react';
import { useAuth } from '@/lib/AuthContext';
import { Camera, Mail, User, Phone, Shield, ArrowLeft, Star, Activity, Settings2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Profile() {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-inter transition-colors duration-300">
      <div className="w-full max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 flex-1 flex flex-col">
        {/* Header */}
        <div className="flex items-center mb-8 gap-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2.5 rounded-full bg-secondary hover:bg-secondary/80 text-secondary-foreground transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-semibold">Profile & Settings</h1>
        </div>

        {/* Content */}
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Left Column: Avatar & Basic Info */}
          <div className="w-full lg:w-1/3 flex flex-col space-y-6">
            <div className="bg-card rounded p-8 flex flex-col items-center relative overflow-hidden group">
              <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-br from-primary/20 to-primary/5"></div>

              <div className="relative mt-8">
                <div className="w-32 h-32 rounded-full border-4 border-background shadow-xl overflow-hidden bg-muted z-10 relative">
                  <img
                    src={"https://api.dicebear.com/7.x/avataaars/svg?seed=Felix&backgroundColor=b6e3f4"}
                    alt="Profile"
                    className="w-full h-full object-cover"
                  />
                </div>
                <button className="absolute bottom-0 right-0 p-2.5 bg-primary text-primary-foreground rounded-full shadow-lg hover:scale-105 transition-transform z-20 ring-4 ring-background">
                  <Camera className="w-4 h-4" />
                </button>
              </div>

              <div className="text-center mt-4 relative z-10">
                <h2 className="text font-bold tracking-tight">User</h2>
                <p className="text-muted-foreground text-sm font-medium mt-1">Member</p>
              </div>

              <div className="flex gap-2 mt-5 relative z-10">
                <span className="px-3.5 py-1.5 bg-primary/10 text-primary border border-primary/20 rounded-full text-xs font-bold tracking-wide uppercase">
                  Premium
                </span>
                <span className="px-3.5 py-1.5 bg-secondary text-secondary-foreground border border-border rounded-full text-xs font-bold tracking-wide flex items-center gap-1">
                  <Star className="w-3 h-3" /> Pro
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Details & Settings */}
          <div className="w-full lg:w-2/3 space-y-6">
            <div className="bg-card shadow rounded-none p-6 sm:p-8 transition-all">
              <h3 className="text-sm font-bold mb-6 flex items-center gap-2">
                Personal Information
              </h3>

              <div className="space-y-5">
                <div>
                  <label className="text-xs font-bold text-muted-foreground ml-1">Full Name</label>
                  <div className="mt-1.5 flex items-center gap-3 px-4 py-3.5 bg-background border border-input rounded focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 transition-all">
                    <User className="w-5 h-5 text-muted-foreground" />
                    <input type="text" className="bg-transparent border-none outline-none flex-1 text-sm font-semibold" />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-muted-foreground ml-1">Email Address</label>
                  <div className="mt-1.5 flex items-center gap-3 px-4 py-3.5 bg-background border border-input rounded focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 transition-all">
                    <Mail className="w-5 h-5 text-muted-foreground" />
                    <input type="email" defaultValue={user?.email as string || "user@example.com"} className="bg-transparent border-none outline-none flex-1 text-sm font-semibold" />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-muted-foreground ml-1">Phone Number</label>
                  <div className="mt-1.5 flex items-center gap-3 px-4 py-3.5 bg-background border border-input rounded focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 transition-all">
                    <Phone className="w-5 h-5 text-muted-foreground" />
                    <input type="tel" defaultValue="+1 (555) 000-0000" className="bg-transparent border-none outline-none flex-1 text-sm font-semibold" />
                  </div>
                </div>
              </div>

              <div className="mt-8 flex justify-end">
                <button className="px-6 py-3 bg-primary text-primary-foreground rounded font-semibold text-sm transition-all">
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
