import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Sparkles, Layout, Palette, Share2, Rocket } from 'lucide-react';

const ComingSoon = () => {
    const navigate = useNavigate();

    const features = [
        {
            num: '01',
            label: 'Auto-Layout',
            desc: 'Perfect spacing, every time',
            icon: <Layout className="w-4 h-4" />
        },
        {
            num: '02',
            label: 'Smart Themes',
            desc: 'Dynamic brand consistency',
            icon: <Palette className="w-4 h-4" />
        },
        {
            num: '03',
            label: 'Export Ready',
            desc: 'PPTX, PDF, and Web',
            icon: <Share2 className="w-4 h-4" />
        },
    ];

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.1
            }
        }
    };

    const itemVariants = {
        hidden: { y: 20, opacity: 0 },
        visible: {
            y: 0,
            opacity: 1
        }
    };

    return (
        <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6 font-inter relative overflow-hidden">

            {/* Background decorative elements */}
            <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[120px] pointer-events-none" />
            <div className="absolute inset-0 dot-pattern opacity-[0.4] pointer-events-none" />

            {/* Back Button */}
            <motion.button
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                onClick={() => navigate('/')}
                className="absolute top-8 left-8 flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm transition-colors group z-10"
            >
                <div className="p-1.5 rounded-full bg-muted/50 group-hover:bg-muted transition-colors">
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
                </div>
                Back to Chat
            </motion.button>

            <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                className="flex flex-col items-center text-center max-w-2xl w-full z-10"
            >
                {/* Heading */}
                <motion.h1
                    variants={itemVariants}
                    className="text-3xl md:text-5xl font-bold tracking-tight mb-6"
                >
                    Maxxie<br />
                    <span className="gradient-text italic font-normal">Slides</span>
                </motion.h1>

                {/* Description */}
                <motion.p
                    variants={itemVariants}
                    className="text-muted-foreground text-base md:text-sm font-light leading-relaxed max-w-md mb-10"
                >
                    Transform your ideas into stunning presentations with AI.
                    Crafted in seconds, designed for impact.
                </motion.p>

                {/* Actions */}
                <motion.div
                    variants={itemVariants}
                    className="flex flex-wrap items-center justify-center gap-4 mb-20"
                >
                    <button className="bg-primary text-primary-foreground px-8 py-3 rounded-full text-sm font-semibold hover:opacity-90 transition-all hover:scale-105 active:scale-95 shadow-lg flex items-center gap-2">
                        <Rocket className="w-4 h-4" />
                        Get Early Access
                    </button>
                    <button className="border border-border bg-background/50 backdrop-blur-sm px-8 py-3 rounded-full text-sm font-medium hover:bg-muted transition-all hover:border-muted-foreground/30">
                        View Demo
                    </button>
                </motion.div>

                {/* Features Grid */}
                <motion.div
                    variants={itemVariants}
                    className="grid grid-cols-1 md:grid-cols-3 w-full border border-border rounded-2xl overflow-hidden bg-muted/30 backdrop-blur-md divide-y md:divide-y-0 md:divide-x divide-border"
                >
                    {features.map((f) => (
                        <div key={f.num} className="p-6 text-left hover:bg-muted/50 transition-colors group">
                            <div className="flex items-center justify-between mb-4">
                                <span className="text-[10px] tracking-widest text-muted-foreground/60 font-bold">{f.num}</span>
                                <div className="text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                                    {f.icon}
                                </div>
                            </div>
                            <span className="block text-sm font-bold text-foreground mb-1 group-hover:text-primary transition-colors">{f.label}</span>
                            <p className="text-xs font-normal text-muted-foreground leading-relaxed">{f.desc}</p>
                        </div>
                    ))}
                </motion.div>

            </motion.div>
        </div>
    );
};

export default ComingSoon;