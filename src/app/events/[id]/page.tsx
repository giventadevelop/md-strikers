"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { EventWithMedia, EventMediaDTO, EventDetailsDTO, EventFeaturedPerformersDTO, EventContactsDTO, EventProgramDirectorsDTO, EventSponsorsJoinDTO } from "@/types";
import { formatInTimeZone } from 'date-fns-tz';
import LocationDisplay from '@/components/LocationDisplay';
import { EventMediaSlideshow } from '@/app/gallery/components/EventMediaSlideshow';
import { Camera, Video, Eye } from 'lucide-react';
import styles from './GalleryThumbnails.module.css';
import cardGridStyles from './CenteredCardGrid.module.css';
import { SponsorCard } from '@/components/sponsors/SponsorCard';
import { isDonationBasedEvent, isTicketedFundraiserEvent } from '@/lib/donation/utils';
import { resolveBuyTicketsTarget, resolveRegisterTarget } from '@/lib/eventcube/utils';
import EventCardResultsPanel from '@/components/competitions/EventCardResultsPanel';
import { ShareButton } from '@/components/ShareButton';
import { CopyFieldButton } from '@/components/CopyFieldButton';
import { cn } from '@/lib/utils';
import { mdIconBtn, mdIconWell, pitchButton } from '@/components/fc-united/pitchUi';
import { PublicRibbonMedia } from '@/components/fc-united/PublicRibbonMedia';

// Helper function to get initials from a name
function getInitials(name: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

// Color palette for cards and placeholders (light versions of design system colors)
const cardColors = [
  { bg: 'bg-blue-50', border: 'border-blue-200', hover: 'hover:bg-blue-100' },
  { bg: 'bg-emerald-50', border: 'border-emerald-200', hover: 'hover:bg-emerald-100' },
  { bg: 'bg-purple-50', border: 'border-purple-200', hover: 'hover:bg-purple-100' },
  { bg: 'bg-amber-50', border: 'border-amber-200', hover: 'hover:bg-amber-100' },
  { bg: 'bg-pink-50', border: 'border-pink-200', hover: 'hover:bg-pink-100' },
  { bg: 'bg-teal-50', border: 'border-teal-200', hover: 'hover:bg-teal-100' },
  { bg: 'bg-indigo-50', border: 'border-indigo-200', hover: 'hover:bg-indigo-100' },
  { bg: 'bg-rose-50', border: 'border-rose-200', hover: 'hover:bg-rose-100' },
];

// Array of modern background colors for sponsor cards (matching homepage)
const cardBackgrounds = [
  'bg-gradient-to-br from-blue-50 to-blue-100',
  'bg-gradient-to-br from-green-50 to-green-100',
  'bg-gradient-to-br from-purple-50 to-purple-100',
  'bg-gradient-to-br from-pink-50 to-pink-100',
  'bg-gradient-to-br from-yellow-50 to-yellow-100',
  'bg-gradient-to-br from-indigo-50 to-indigo-100',
  'bg-gradient-to-br from-teal-50 to-teal-100',
  'bg-gradient-to-br from-orange-50 to-orange-100',
  'bg-gradient-to-br from-cyan-50 to-cyan-100',
  'bg-gradient-to-br from-rose-50 to-rose-100'
];

// Function to get random background color for each sponsor
const getSponsorBackground = (index: number) => {
  return cardBackgrounds[index % cardBackgrounds.length];
};

// Avatar gradient colors (matching design system with variations)
const avatarGradients = [
  { from: 'from-blue-500', to: 'to-blue-600' },
  { from: 'from-emerald-500', to: 'to-emerald-600' },
  { from: 'from-purple-500', to: 'to-purple-600' },
  { from: 'from-amber-500', to: 'to-amber-600' },
  { from: 'from-pink-500', to: 'to-pink-600' },
  { from: 'from-teal-500', to: 'to-teal-600' },
  { from: 'from-indigo-500', to: 'to-indigo-600' },
  { from: 'from-rose-500', to: 'to-rose-600' },
  { from: 'from-primary', to: 'to-secondary' },
  { from: 'from-accent', to: 'to-primary' },
];

// Button color variants
const buttonColors = [
  { bg: 'bg-blue-500', hover: 'hover:bg-blue-600', text: 'text-white', border: 'border-blue-400' },
  { bg: 'bg-emerald-500', hover: 'hover:bg-emerald-600', text: 'text-white', border: 'border-emerald-400' },
  { bg: 'bg-purple-500', hover: 'hover:bg-purple-600', text: 'text-white', border: 'border-purple-400' },
  { bg: 'bg-amber-500', hover: 'hover:bg-amber-600', text: 'text-white', border: 'border-amber-400' },
  { bg: 'bg-pink-500', hover: 'hover:bg-pink-600', text: 'text-white', border: 'border-pink-400' },
  { bg: 'bg-teal-500', hover: 'hover:bg-teal-600', text: 'text-white', border: 'border-teal-400' },
];

// Helper to get consistent color based on index or name hash
function getColorIndex(str: string | number, max: number): number {
  if (typeof str === 'number') return str % max;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash) % max;
}

// Helper function to create a data URL for placeholder avatar with initials
function createPlaceholderAvatar(name: string, size: number = 64): string {
  const initials = getInitials(name);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background gradient
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, '#8B7D6B');
  gradient.addColorStop(1, '#A0926B');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  // Text
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold ${size * 0.4}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, size / 2, size / 2);

  return canvas.toDataURL();
}

export default function EventDetailsPage() {
  const params = useParams();
  const eventId = params?.id;
  const [event, setEvent] = useState<EventDetailsDTO | null>(null);
  const [media, setMedia] = useState<EventMediaDTO[]>([]);
  const [agendaFlyer, setAgendaFlyer] = useState<EventMediaDTO | null>(null);
  const [featuredPerformers, setFeaturedPerformers] = useState<EventFeaturedPerformersDTO[]>([]);
  const [contacts, setContacts] = useState<EventContactsDTO[]>([]);
  const [programDirectors, setProgramDirectors] = useState<EventProgramDirectorsDTO[]>([]);
  const [sponsors, setSponsors] = useState<EventSponsorsJoinDTO[]>([]);
  const [sponsorBannerImages, setSponsorBannerImages] = useState<Map<number, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [showSlideshow, setShowSlideshow] = useState(false);
  const [showAgendaFlyerSlideshow, setShowAgendaFlyerSlideshow] = useState(false);
  const [slideshowInitialIndex, setSlideshowInitialIndex] = useState(0);
  // Track failed images for placeholder fallback
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  // Focus group filter and options for gallery
  const [eventFocusGroupIdFilter, setEventFocusGroupIdFilter] = useState<number | null>(null);
  const [eventFocusGroupOptions, setEventFocusGroupOptions] = useState<{ id: number; name: string }[]>([]);
  const [focusGroupNameByAssociationId, setFocusGroupNameByAssociationId] = useState<Record<number, string>>({});
  const [resultsOpen, setResultsOpen] = useState(false);

  useEffect(() => {
    async function fetchEventDetails() {
      if (!eventId) return;
      setLoading(true);
      try {
        // Fetch event details
        const eventRes = await fetch(`/api/proxy/event-details/${eventId}`);
        const eventData: EventDetailsDTO = await eventRes.json();
        setEvent(eventData);

        // Fetch event focus groups and focus group names for filter/labels
        try {
          const efgRes = await fetch(`/api/proxy/event-focus-groups?eventId.equals=${eventId}`);
          const efgData = await efgRes.json();
          const eventFocusGroups = Array.isArray(efgData) ? efgData : [efgData];
          const fgRes = await fetch(`/api/proxy/focus-groups?size=500&sort=name,asc`);
          const fgData = await fgRes.json();
          const focusGroups = Array.isArray(fgData) ? fgData : [fgData];
          const byId = new Map<number, { name: string }>();
          focusGroups.forEach((f: { id?: number; name: string }) => { if (f.id != null) byId.set(f.id, { name: f.name }); });
          const names: Record<number, string> = {};
          const options: { id: number; name: string }[] = [];
          eventFocusGroups.forEach((efg: { id?: number; focusGroupId?: number }) => {
            if (efg.id != null && efg.focusGroupId != null) {
              const name = byId.get(efg.focusGroupId)?.name ?? `Focus group ${efg.id}`;
              names[efg.id] = name;
              options.push({ id: efg.id, name });
            }
          });
          setEventFocusGroupOptions(options);
          setFocusGroupNameByAssociationId(names);
        } catch (e) {
          console.warn('Failed to fetch event focus groups:', e);
        }

        // Media is fetched in a separate effect that respects focus group filter
        // Fetch featured performers
        try {
          const performersParams = new URLSearchParams({
            'eventId.equals': eventId.toString(),
            'isActive.equals': 'true'
            // Removed sort parameter to avoid backend parsing errors
          });
          const performersRes = await fetch(`/api/proxy/event-featured-performers?${performersParams.toString()}`);

          if (!performersRes.ok) {
            console.warn('Featured performers fetch failed:', performersRes.status, performersRes.statusText);
            setFeaturedPerformers([]);
          } else {
            const contentType = performersRes.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
              const performersData = await performersRes.json();
              setFeaturedPerformers(Array.isArray(performersData) ? performersData : [performersData]);
            } else {
              console.warn('Featured performers response is not JSON:', contentType);
              setFeaturedPerformers([]);
            }
          }
        } catch (err) {
          console.error('Error fetching featured performers:', err);
          setFeaturedPerformers([]);
        }

        // Fetch contacts
        try {
          const contactsParams = new URLSearchParams({
            'eventId.equals': eventId.toString()
          });
          const contactsRes = await fetch(`/api/proxy/event-contacts?${contactsParams.toString()}`);

          if (!contactsRes.ok) {
            console.warn('Contacts fetch failed:', contactsRes.status, contactsRes.statusText);
            setContacts([]);
          } else {
            const contentType = contactsRes.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
              const contactsData = await contactsRes.json();
              setContacts(Array.isArray(contactsData) ? contactsData : [contactsData]);
            } else {
              console.warn('Contacts response is not JSON:', contentType);
              setContacts([]);
            }
          }
        } catch (err) {
          console.error('Error fetching contacts:', err);
          setContacts([]);
        }

        // Fetch program directors
        try {
          const directorsParams = new URLSearchParams({
            'eventId.equals': eventId.toString()
          });
          const directorsRes = await fetch(`/api/proxy/event-program-directors?${directorsParams.toString()}`);

          if (!directorsRes.ok) {
            console.warn('Program directors fetch failed:', directorsRes.status, directorsRes.statusText);
            setProgramDirectors([]);
          } else {
            const contentType = directorsRes.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
              const directorsData = await directorsRes.json();
              setProgramDirectors(Array.isArray(directorsData) ? directorsData : [directorsData]);
            } else {
              console.warn('Program directors response is not JSON:', contentType);
              setProgramDirectors([]);
            }
          }
        } catch (err) {
          console.error('Error fetching program directors:', err);
          setProgramDirectors([]);
        }

        // Fetch sponsors from event-sponsors-join table
        try {
          const sponsorsRes = await fetch(`/api/proxy/event-sponsors-join/event/${eventId}`);

          if (!sponsorsRes.ok) {
            console.warn('Sponsors fetch failed:', sponsorsRes.status, sponsorsRes.statusText);
            setSponsors([]);
          } else {
            const contentType = sponsorsRes.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
              const sponsorsData = await sponsorsRes.json();
              let sponsorsArray = Array.isArray(sponsorsData) ? sponsorsData : [sponsorsData];

              // Populate sponsor details if they're missing (sponsor object might only have ID)
              console.log('🔄 Checking and populating sponsor details...');
              const populatedSponsors = await Promise.all(
                sponsorsArray.map(async (joinRecord: EventSponsorsJoinDTO) => {
                  // Skip if no sponsor reference
                  if (!joinRecord.sponsor) {
                    console.warn('⚠️ Join record missing sponsor reference:', joinRecord.id);
                    return joinRecord;
                  }

                  // Check if sponsor has ID but missing details (like name)
                  if (joinRecord.sponsor.id && !joinRecord.sponsor.name) {
                    console.log('🔍 Fetching sponsor details for ID:', joinRecord.sponsor.id);
                    try {
                      const sponsorDetailsRes = await fetch(`/api/proxy/event-sponsors/${joinRecord.sponsor.id}`, {
                        cache: 'no-store',
                      });

                      if (sponsorDetailsRes.ok) {
                        const sponsorDetails = await sponsorDetailsRes.json();
                        console.log('✅ Fetched sponsor details:', sponsorDetails);
                        return {
                          ...joinRecord,
                          sponsor: sponsorDetails
                        };
                      } else {
                        console.warn('⚠️ Failed to fetch sponsor details for ID:', joinRecord.sponsor.id, sponsorDetailsRes.status);
                        // Return original record even if fetch failed
                        return joinRecord;
                      }
                    } catch (error) {
                      console.warn('⚠️ Error fetching sponsor details:', error);
                      // Return original record even if fetch failed
                      return joinRecord;
                    }
                  } else if (joinRecord.sponsor.name) {
                    // Sponsor details already populated
                    console.log('✅ Sponsor details already populated for:', joinRecord.sponsor.name);
                  }
                  return joinRecord;
                })
              );

              console.log('✅ Populated sponsors:', populatedSponsors);
              setSponsors(populatedSponsors);

              // Fetch banner images for each sponsor from event_media table
              const bannerImageMap = new Map<number, string>();
              await Promise.all(
                populatedSponsors.map(async (joinRecord: EventSponsorsJoinDTO) => {
                  if (!joinRecord.sponsor?.id) return;

                  try {
                    // Build query parameters for banner image lookup
                    const params = new URLSearchParams();
                    params.append('eventId.equals', eventId.toString());
                    params.append('sponsorId.equals', joinRecord.sponsor.id.toString());
                    params.append('eventMediaType.equals', 'SPONSOR_BANNER');

                    // Add eventSponsorsJoinId if available
                    if (joinRecord.id) {
                      params.append('eventSponsorsJoinId.equals', joinRecord.id.toString());
                    }

                    // Sort by priority ranking (ascending - lower = higher priority)
                    params.append('sort', 'priorityRanking,asc');

                    const bannerRes = await fetch(`/api/proxy/event-medias?${params.toString()}`);
                    if (bannerRes.ok) {
                      const bannerData = await bannerRes.json();

                      // Handle paginated response (Spring Data REST format)
                      let bannerMedia: EventMediaDTO[] = [];
                      if (bannerData && typeof bannerData === 'object' && '_embedded' in bannerData && 'eventMedias' in bannerData._embedded) {
                        bannerMedia = Array.isArray(bannerData._embedded.eventMedias) ? bannerData._embedded.eventMedias : [];
                      } else {
                        bannerMedia = Array.isArray(bannerData) ? bannerData : [bannerData];
                      }

                      // Get the first (highest priority) banner image
                      const bannerImage = bannerMedia.find((m: EventMediaDTO) => m.fileUrl);
                      if (bannerImage?.fileUrl) {
                        bannerImageMap.set(joinRecord.sponsor.id, bannerImage.fileUrl);
                        console.log(`✅ Found banner image for sponsor ${joinRecord.sponsor.id}:`, bannerImage.fileUrl);
                      } else {
                        console.log(`⚠️ No banner image found for sponsor ${joinRecord.sponsor.id}`);
                      }
                    }
                  } catch (error) {
                    console.warn(`⚠️ Error fetching banner image for sponsor ${joinRecord.sponsor.id}:`, error);
                  }
                })
              );

              setSponsorBannerImages(bannerImageMap);
            } else {
              console.warn('Sponsors response is not JSON:', contentType);
              setSponsors([]);
            }
          }
        } catch (err) {
          console.error('Error fetching sponsors:', err);
          setSponsors([]);
        }
      } catch (err) {
        setEvent(null);
        setMedia([]);
        setFeaturedPerformers([]);
        setContacts([]);
        setProgramDirectors([]);
        setSponsors([]);
      } finally {
        setLoading(false);
      }
    }
    fetchEventDetails();
  }, [eventId]);

  // Fetch media (depends on focus group filter)
  useEffect(() => {
    async function fetchMedia() {
      if (!eventId) return;
      const params = new URLSearchParams({
        'eventId.equals': eventId.toString(),
        'isEventManagementOfficialDocument.equals': 'false',
        'isPublic.equals': 'true',
        size: '100',
        sort: 'updatedAt,desc',
      });
      if (eventFocusGroupIdFilter != null) {
        params.set('eventFocusGroupId.equals', String(eventFocusGroupIdFilter));
      }
      const mediaRes = await fetch(`/api/proxy/event-medias?${params.toString()}`);
      const mediaData = await mediaRes.json();
      setMedia(Array.isArray(mediaData) ? mediaData : [mediaData]);

      const flyerParams = new URLSearchParams({
        'eventId.equals': eventId.toString(),
        'isAgendaFlyer.equals': 'true',
        'isPublic.equals': 'true',
        size: '1',
      });
      const flyerRes = await fetch(`/api/proxy/event-medias?${flyerParams.toString()}`);
      if (flyerRes.ok) {
        const flyerData = await flyerRes.json();
        const flyerList = Array.isArray(flyerData) ? flyerData : flyerData ? [flyerData] : [];
        const first = flyerList[0] as EventMediaDTO | undefined;
        setAgendaFlyer(first?.fileUrl || first?.preSignedUrl ? first : null);
      } else {
        setAgendaFlyer(null);
      }
    }
    fetchMedia();
  }, [eventId, eventFocusGroupIdFilter]);

  if (loading) {
    return (
      <main className="md-ev flex flex-1 flex-col">
        <div className="md-ev-hero md-ribbon-host" aria-label="Loading event">
          <PublicRibbonMedia />
          <div className="md-ev-wrap">
            <p className="md-ev-kicker"><span />Event</p>
            <h1>Loading…</h1>
            <p>Fetching event details.</p>
          </div>
        </div>
        <div className="px-4 py-16 text-center text-[#60738c]">Loading event details…</div>
      </main>
    );
  }
  if (!event) {
    return (
      <main className="md-ev flex flex-1 flex-col">
        <div className="md-ev-hero md-ribbon-host" aria-label="Event not found">
          <PublicRibbonMedia />
          <div className="md-ev-wrap">
            <p className="md-ev-kicker"><span />Event</p>
            <h1>Not found</h1>
            <p>This event is unavailable or was removed.</p>
          </div>
        </div>
        <div className="px-4 py-12 text-center">
          <Link href="/events" className={cn(pitchButton.primaryOnLight, 'inline-flex')}>
            Back to all events
          </Link>
        </div>
      </main>
    );
  }

  // Find hero image - Prioritize isHomePageHeroImage, then fallback to eventFlyer
  const isAgendaItemThumbnail = (m: EventMediaDTO) =>
    /\bagenda thumbnail\b/i.test(m.title || '');
  const isWrongEventMediaPath = (m: EventMediaDTO) => {
    const match = (m.fileUrl || '').match(/\/event-id\/(\d+)\//i);
    return Boolean(match && eventId && String(match[1]) !== String(eventId));
  };
  const galleryPriority = (m: EventMediaDTO) => {
    if (m.isHomePageHeroImage || m.isActiveHeroImage) return 100;
    if (m.isFeaturedEventImage || m.isHeroImage) return 90;
    if (m.eventFlyer) return 80;
    if (m.isAgendaFlyer) return 70;
    if (m.isLiveEventImage) return 60;
    return 0;
  };

  const heroImage = media.find((m) => m.isHomePageHeroImage && m.fileUrl && !m.isAgendaFlyer) ||
                    media.find((m) => m.eventFlyer && m.fileUrl && !m.isAgendaFlyer) ||
                    media.find((m) => m.fileUrl && !m.isAgendaFlyer && !isAgendaItemThumbnail(m));
  // Use default hero image if no hero image found (same as events page)
  const heroImageUrl = heroImage?.fileUrl || "/images/default_placeholder_hero_image.jpeg";

  // Bottom gallery: include hero / cover / agenda flyer and other current event images.
  // Exclude per-row agenda thumbnails and stale S3 paths from a different event-id.
  const gallerySources = [...media];
  if (agendaFlyer?.id && !gallerySources.some((m) => m.id === agendaFlyer.id)) {
    gallerySources.push(agendaFlyer);
  }
  const gallery = gallerySources
    .filter((m) =>
      Boolean(m.fileUrl || m.preSignedUrl) &&
      !isAgendaItemThumbnail(m) &&
      !isWrongEventMediaPath(m) &&
      m.isPublic !== false
    )
    .slice()
    .sort((a, b) => {
      const byPriority = galleryPriority(b) - galleryPriority(a);
      if (byPriority !== 0) return byPriority;
      const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return bTime - aTime;
    });
  const agendaFlyerUrl = agendaFlyer?.fileUrl || agendaFlyer?.preSignedUrl || null;

  // Get preview images (first 12 media items for grid display)
  const previewMedia = gallery.slice(0, 12);
  const remainingCount = Math.max(0, gallery.length - 12);

  // Helper functions for media type display
  const getMediaTypeIcon = (mediaType: string) => {
    if (mediaType.startsWith('video/')) {
      return <Video className="w-4 h-4" />;
    }
    return <Camera className="w-4 h-4" />;
  };

  const getMediaTypeColor = (mediaType: string) => {
    if (mediaType.startsWith('video/')) {
      return 'text-red-600 bg-red-100';
    }
    return 'text-blue-600 bg-blue-100';
  };

  // Helper to generate Google Calendar URL
  function toGoogleCalendarDate(date: string, time: string) {
    if (!date || !time) return '';
    const [year, month, day] = date.split('-');
    let [hour, minute] = time.split(':');
    let ampm = '';
    if (minute && minute.includes(' ')) {
      [minute, ampm] = minute.split(' ');
    }
    let h = parseInt(hour, 10);
    if (ampm && ampm.toUpperCase() === 'PM' && h !== 12) h += 12;
    if (ampm && ampm.toUpperCase() === 'AM' && h === 12) h = 0;
    return `${year}${month}${day}T${String(h).padStart(2, '0')}${minute || '00'}00`;
  }

  // Helper to format time with AM/PM
  function formatTime(time: string): string {
    if (!time) return '';
    // Accepts 'HH:mm' or 'hh:mm AM/PM' and returns 'hh:mm AM/PM'
    if (time.match(/AM|PM/i)) return time;
    const [hourStr, minute] = time.split(':');
    let hour = parseInt(hourStr, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12 || 12;
    return `${hour}:${minute || '00'} ${ampm}`;
  }

  // Helper to format date
  function formatDate(dateString: string, timezone: string = 'America/New_York'): string {
    if (!dateString) return '';
    // Use formatInTimeZone to display the date in the event's timezone
    return formatInTimeZone(dateString, timezone, 'EEEE, MMMM d, yyyy');
  }

  const isUpcoming = (() => {
    const today = new Date();
    const eventDate = event.startDate ? new Date(event.startDate) : null;
    return eventDate && eventDate >= today;
  })();

  const calendarLink = (() => {
    if (!isUpcoming) return '';
    const start = toGoogleCalendarDate(event.startDate, event.startTime);
    const end = toGoogleCalendarDate(event.endDate, event.endTime);
    const text = encodeURIComponent(event.title);
    const details = encodeURIComponent(event.description || '');
    const location = encodeURIComponent(event.location || '');
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${start}/${end}&details=${details}&location=${location}`;
  })();

  const heroSubtitle = [
    event.startDate
      ? formatDate(event.startDate, event.timezone || 'America/New_York')
      : null,
    event.location || null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <main className="md-ev">
      <div className="md-ev-hero md-ribbon-host" aria-label={event.title}>
        <PublicRibbonMedia />
        <div className="md-ev-wrap">
          <nav className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-[#c3d3e8]" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-white transition-colors">Home</Link>
            <span className="mx-3 opacity-40" aria-hidden>/</span>
            <Link href="/events" className="hover:text-white transition-colors">Events</Link>
            <span className="mx-3 opacity-40" aria-hidden>/</span>
            <span className="text-[#ffc857]">{event.title}</span>
          </nav>
          <p className="md-ev-kicker"><span />Event</p>
          <h1>{event.title}</h1>
          {heroSubtitle ? <p>{heroSubtitle}</p> : null}
        </div>
      </div>

      {/* Event flyer — full image, contained, no crop */}
      <section className="relative w-full bg-[#0b2d59]" aria-label="Event flyer">
        <div className="relative mx-auto flex w-full max-w-[1280px] items-center justify-center px-4 py-6 sm:px-6">
          <div className="relative w-full overflow-hidden rounded-2xl bg-[#071b38]" style={{ minHeight: '200px' }}>
            <Image
              src={heroImageUrl}
              alt={event.title || 'Event flyer'}
              width={1920}
              height={1080}
              className="mx-auto h-auto w-full object-contain"
              style={{ maxHeight: '70vh' }}
              priority
            />
          </div>
        </div>
      </section>

      {/* Event details card */}
      <div className="md-ev-wrap px-4 pb-16 sm:px-6 lg:px-8" style={{ marginTop: '-2rem', position: 'relative', zIndex: 2 }}>
        <div className="overflow-hidden rounded-2xl border border-[rgba(7,27,56,0.08)] bg-white shadow-[0_2px_4px_rgba(7,27,56,0.06),0_16px_36px_rgba(7,27,56,0.14)]">
          <div className="flex flex-col h-full">
            <div className="relative border-t border-[rgba(7,27,56,0.06)] p-6 sm:p-8">
              {/* Action Buttons - Register Here and Buy Tickets - Top Right Corner */}
              {(() => {
                if (!event.startDate) return null;

                // Get today's date in YYYY-MM-DD format using local timezone
                const today = new Date();
                const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

                // Compare dates as strings to avoid timezone parsing issues
                const eventDateStr = event.startDate ? event.startDate.split('T')[0] : null;

                if (!eventDateStr) return null;

                // Check if event date is today or in the future
                const isToday = eventDateStr === todayStr;
                const isFuture = eventDateStr > todayStr;
                const isUpcomingLocal = isToday || isFuture;
                const isPast = !isUpcomingLocal;

                // Determine which buttons to show
                const registerTarget = isUpcomingLocal ? resolveRegisterTarget(event) : null;
                        const showRegisterButton = registerTarget != null;
                const buyTicketsTarget = isUpcomingLocal ? resolveBuyTicketsTarget(event, { internalPath: 'tickets' }) : null;
                // Show Make a Donation button for donation-based events
                // BUT NOT if it's a ticketed fundraiser (use fundraiser image instead)
                const showDonationButton = isDonationBasedEvent(event) && isUpcomingLocal && !isTicketedFundraiserEvent(event);
                const showCompetitionLinks = event.isCompetitionEvent === true;
                const showResultsButton = event.isCompetitionEvent === true && isPast;

                // Don't render if no buttons should be shown
                if (!showRegisterButton && !buyTicketsTarget && !showDonationButton && !showCompetitionLinks && !showResultsButton) return null;

                return (
                  <div className="absolute top-4 right-4 lg:top-6 lg:right-6 z-10 flex flex-col gap-2">
                    {/* Register Here Button - Show if registration is required */}
                    {registerTarget && (
                      <Link
                        href={registerTarget.href}
                        className={cn(pitchButton.primaryOnLight, 'inline-flex shrink-0 items-center gap-2 px-5')}
                        title="Register Here"
                        aria-label="Register Here"
                        {...(registerTarget.kind === 'external'
                          ? { target: '_blank', rel: 'noopener noreferrer' }
                          : {})}
                      >
                        Register Here
                      </Link>
                    )}

                    {buyTicketsTarget && (() => {
                      const useFundraiserImage =
                        isTicketedFundraiserEvent(event) &&
                        buyTicketsTarget.kind === 'internal' &&
                        buyTicketsTarget.href.includes('givebutter');
                      return (
                    <Link
                      href={buyTicketsTarget.href}
                      className={`transition-transform hover:scale-105 ${isPast ? 'opacity-50 cursor-not-allowed' : ''}`}
                      title="Buy Tickets"
                      aria-label="Buy Tickets"
                      {...(buyTicketsTarget.kind === 'external'
                        ? { target: '_blank', rel: 'noopener noreferrer' }
                        : {})}
                    >
                      <img
                        alt="Buy Tickets"
                        className="object-contain w-[150px] h-[52px] sm:w-[200px] sm:h-[70px]"
                        src={
                          useFundraiserImage
                            ? '/images/buy_tickets_click_here_fundraiser.png'
                            : '/images/buy_tickets_click_here_red.webp'
                        }
                      />
                    </Link>
                      );
                    })()}

                    {/* Make a Donation Button - Show for donation-based events (not ticketed fundraiser) */}
                    {showDonationButton && (
                      <Link
                        href={`/events/${event.id}/donation`}
                        className={cn(pitchButton.ghostOnLight, 'inline-flex shrink-0 items-center gap-2 px-5')}
                        title="Make a Donation"
                        aria-label="Make a Donation"
                      >
                        Make a Donation
                      </Link>
                    )}

                    {showCompetitionLinks && (
                      <Link
                        href={`/events/${event.id}/competitions`}
                        className={cn(pitchButton.ghostOnLight, 'inline-flex shrink-0 items-center gap-2 px-5')}
                        title="Competitions"
                        aria-label="Competitions"
                      >
                        Competitions
                      </Link>
                    )}

                    {showResultsButton && (
                      <button
                        type="button"
                        className={cn(pitchButton.ghostOnLight, 'inline-flex shrink-0 items-center gap-2 px-5')}
                        title={resultsOpen ? 'Hide Result' : 'Show Result'}
                        aria-label={resultsOpen ? 'Hide Result' : 'Show Result'}
                        aria-expanded={resultsOpen}
                        aria-controls={`event-results-${event.id}`}
                        onClick={() => setResultsOpen((open) => !open)}
                      >
                        {resultsOpen ? 'Hide Result' : 'Result'}
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Title (also in hero; keep for context above actions on small screens) */}
              <h2 className="mb-3 text-2xl font-extrabold tracking-tight text-[#071b38] sm:pr-48 lg:pr-56">
                {event.title}
              </h2>

              {/* Caption */}
              {event.caption && (
                <p className="mb-4 text-lg text-[#60738c] sm:pr-48 lg:pr-56">
                  {event.caption}
                </p>
              )}

              {resultsOpen && event.id && (
                <div className="mt-6 mb-4">
                  <EventCardResultsPanel eventId={event.id} eventTitle={event.title} />
                </div>
              )}

              {/* Event Details - Centered flexbox layout */}
              <div className="mb-6 flex flex-wrap justify-center gap-3 lg:mx-auto lg:max-w-4xl">
                <div className="flex w-full items-center gap-3 text-[#10233f] sm:w-auto sm:min-w-[280px]">
                  <div className={mdIconWell} aria-hidden>
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <span className="text-lg font-semibold">
                    {formatDate(event.startDate || '', event.timezone || 'America/New_York')}
                  </span>
                </div>
                {event.startTime && event.endTime && (
                  <div className="flex w-full items-center gap-3 text-[#10233f] sm:w-auto sm:min-w-[280px]">
                    <div className={mdIconWell} aria-hidden>
                      <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <span className="text-lg font-semibold">
                      {formatTime(event.startTime)} - {formatTime(event.endTime)} (EDT)
                    </span>
                  </div>
                )}
                {event.location && (
                  <div className="flex w-full items-center gap-3 text-[#10233f] sm:w-auto sm:min-w-[280px]">
                    <div className={mdIconWell} aria-hidden>
                      <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    </div>
                    <span className="text-lg font-semibold">
                      {event.location}
                    </span>
                    <div className="ml-2 flex flex-wrap items-center gap-2">
                      <CopyFieldButton
                        value={event.location || ''}
                        label="address"
                      />
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location || '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={mdIconBtn.maps}
                        title="Open in Google Maps"
                        aria-label="Open location in Google Maps"
                      >
                        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                        </svg>
                      </a>
                      {event.id != null && (
                        <ShareButton
                          url={`/events/${event.id}`}
                          title={event.title || 'Event'}
                          text={event.title || 'Event'}
                        />
                      )}
                    </div>
                  </div>
                )}
                {!event.location && event.id != null && (
                  <div className="flex w-full items-center gap-3 text-[#10233f] sm:w-auto sm:min-w-[280px]">
                    <ShareButton
                      url={`/events/${event.id}`}
                      title={event.title || 'Event'}
                      text={event.title || 'Event'}
                    />
                  </div>
                )}
              </div>

              {/* Description */}
              {event.description && (
                <div className="mb-10 px-1 lg:mx-auto lg:max-w-4xl">
                  <div className="rounded-2xl border border-[rgba(16,74,145,0.12)] bg-[#f4f7fb] px-6 py-8 sm:px-10 sm:py-10">
                    <div className="mb-5">
                      <h3 className="text-xl font-extrabold uppercase tracking-tight text-[#071b38]">
                        Event Overview
                      </h3>
                      <p className="mt-1 text-sm text-[#60738c]">
                        What to expect at this Maryland Strikers event
                      </p>
                    </div>
                    {event.description.split(/\n{2,}|\r\n\r\n/).map((paragraph, idx) => (
                      <p
                        key={idx}
                        className="mb-4 text-base leading-relaxed text-[#10233f] last:mb-0 sm:text-lg"
                      >
                        {paragraph.trim()}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {/* Directions to Venue */}
              {event.directionsToVenue && event.directionsToVenue.trim().length > 0 && (
                <div className="mb-10 lg:max-w-4xl lg:mx-auto px-3">
                  <div className="relative rounded-3xl border border-white/70 bg-gradient-to-br from-emerald-50 via-white to-emerald-100 shadow-[0_22px_45px_-25px_rgba(15,23,42,0.35)] px-8 sm:px-12 py-10 text-center">
                    <div className="absolute inset-0 rounded-3xl pointer-events-none" style={{
                      background: 'linear-gradient(135deg, rgba(255,255,255,0.7) 0%, rgba(214,247,234,0.25) 45%, rgba(58,162,125,0.2) 100%)'
                    }}/>
                    <div className="relative z-10 text-left">
                      <div className="flex items-center gap-3 mb-5">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-md">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3c2.755 0 5 2.22 5 4.958 0 2.089-1.27 4.99-3.76 8.695a1.25 1.25 0 01-2.08 0C8.67 12.948 7 10.047 7 7.958 7 5.22 9.245 3 12 3z" />
                            <circle cx="12" cy="8" r="1.8" />
                          </svg>
                        </div>
                        <div>
                          <h3 className="font-heading text-[1.2rem] sm:text-[1.3rem] text-emerald-900 font-semibold">
                            Directions to the Venue
                          </h3>
                          <p className="text-sm text-emerald-700/80">
                            Helpful guidance to reach the celebration space
                          </p>
                        </div>
                      </div>
                      {event.directionsToVenue
                        .split(/\r?\n/)
                        .map((line) => line.trim())
                        .filter((line) => line.length > 0)
                        .map((line, idx) => (
                          <p
                            key={idx}
                            className="font-heading text-[1.05rem] sm:text-[1.15rem] text-emerald-900 leading-relaxed tracking-[0.01em] mb-4 last:mb-0"
                          >
                            {line}
                          </p>
                        ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Contact Information Section */}
              {contacts.length > 0 && (
                <div className="mb-6">
                  <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-3">
                    <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
                      <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                      </svg>
                    </div>
                    Contact Information
                  </h2>
                  <div className={`${cardGridStyles.centeredCardGrid} items-stretch`}>
                    {contacts.map((contact, index) => {
                      const gradientBackground = cardBackgrounds[getColorIndex(contact.id || contact.name || index, cardBackgrounds.length)];
                      return (
                      <div
                        key={contact.id}
                        className={`${cardGridStyles.cardItem} ${gradientBackground} group relative overflow-hidden rounded-2xl border border-white/50 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1 flex flex-col h-full`}
                      >
                        <div className="absolute inset-0 pointer-events-none opacity-0 transition-opacity duration-300 bg-white/25 group-hover:opacity-100" />
                        <div className="relative z-10 flex flex-col h-full pl-3">
                          <h3 className="font-heading text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
                            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/70 shadow-sm">
                              <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 10c0 6-9 13-9 13S3 16 3 10a8 8 0 1 1 16 0z" />
                              </svg>
                            </span>
                            {contact.name}
                          </h3>
                          <div className="space-y-4 text-sm text-gray-700">
                            {contact.phone && (
                              <div className="flex items-center gap-3">
                                <div className="flex-shrink-0 w-9 h-9 rounded-xl bg-emerald-100/90 text-emerald-700 flex items-center justify-center shadow-sm">
                                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5a2 2 0 0 1 2-2h1.11a2 2 0 0 1 1.94 1.515l.72 2.878a2 2 0 0 1-.43 1.807l-.97 1.09a16 16 0 0 0 6.069 6.069l1.09-.97a2 2 0 0 1 1.807-.43l2.878.72A2 2 0 0 1 21 18.89V20a2 2 0 0 1-2 2h-.75C11.44 22 5 15.56 5 7.75V7a2 2 0 0 1 2-2h.25" />
                                  </svg>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs uppercase tracking-wide text-gray-500 font-semibold">Phone</p>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <a href={`tel:${contact.phone}`} className="text-base font-semibold text-emerald-700 hover:text-emerald-900 transition-colors duration-200">
                                      {contact.phone}
                                    </a>
                                    <CopyFieldButton value={contact.phone} label="phone number" />
                                  </div>
                                </div>
                              </div>
                            )}
                            {contact.email && (
                              <div className="flex items-center gap-3">
                                <div className="flex-shrink-0 w-9 h-9 rounded-xl bg-sky-100/90 text-sky-700 flex items-center justify-center shadow-sm">
                                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 4.26a2 2 0 0 0 1.98 0L21 8m-2 8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8" />
                                  </svg>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs uppercase tracking-wide text-gray-500 font-semibold">Email</p>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <a href={`mailto:${contact.email}`} className="text-base font-semibold text-sky-700 hover:text-sky-900 transition-colors duration-200 break-all">
                                      {contact.email}
                                    </a>
                                    <CopyFieldButton value={contact.email} label="email address" />
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                          <div className="mt-6 pt-4 border-t border-white/50 grid grid-cols-2 gap-3 text-center">
                          {contact.phone && (
                              <a href={`tel:${contact.phone}`} className="inline-flex items-center justify-center gap-2 bg-white/70 text-emerald-700 font-semibold py-2 rounded-xl shadow-sm hover:bg-white transition-colors duration-200">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5a2 2 0 0 1 2-2h1.11a2 2 0 0 1 1.94 1.515l.72 2.878a2 2 0 0 1-.43 1.807l-.97 1.09a16 16 0 0 0 6.069 6.069l1.09-.97a2 2 0 0 1 1.807-.43l2.878.72A2 2 0 0 1 21 18.89V20a2 2 0 0 1-2 2h-.75C11.44 22 5 15.56 5 7.75V7a2 2 0 0 1 2-2h.25" />
                                </svg>
                                Call
                              </a>
                          )}
                          {contact.email && (
                              <a href={`mailto:${contact.email}`} className="inline-flex items-center justify-center gap-2 bg-white/70 text-sky-700 font-semibold py-2 rounded-xl shadow-sm hover:bg-white transition-colors duration-200">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 4.26a2 2 0 0 0 1.98 0L21 8m-2 8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8" />
                                </svg>
                                Email
                              </a>
                          )}
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Featured Performers Section */}
              {featuredPerformers.length > 0 && (
                <div className="mb-6">
                  <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-3 justify-center lg:justify-start">
                    <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-yellow-100 flex items-center justify-center">
                      <svg className="w-8 h-8 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                      </svg>
                    </div>
                    Featured Guests
                  </h2>
                  <div className={`${cardGridStyles.centeredCardGrid} items-stretch`}>
                    {featuredPerformers.map((performer, index) => {
                      const colorIndex = getColorIndex(performer.id || performer.name || index, cardColors.length);
                      const cardColor = cardColors[colorIndex];
                      const gradientBackground = cardBackgrounds[getColorIndex(performer.id || performer.name || index, cardBackgrounds.length)];
                      const avatarGradient = avatarGradients[getColorIndex(performer.id || performer.name || index, avatarGradients.length)];
                      return (
                      <div
                        key={performer.id}
                        className={`${cardGridStyles.cardItem} ${gradientBackground} group relative overflow-hidden rounded-2xl border border-white/50 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1 flex flex-col h-full`}
                      >
                        <div className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-white/30" />
                        <div className="flex items-start gap-4">
                          <div className={`relative w-20 h-20 flex-shrink-0 rounded-full overflow-hidden ring-4 ring-white/70 shadow-xl bg-gradient-to-br ${avatarGradient.from} ${avatarGradient.to}`}>
                            {performer.portraitImageUrl && !failedImages.has(`performer-${performer.id}`) ? (
                              <Image
                                src={performer.portraitImageUrl}
                                alt={performer.name}
                                fill
                                className="object-cover"
                                onError={() => {
                                  // Mark this image as failed
                                  setFailedImages(prev => new Set(prev).add(`performer-${performer.id}`));
                                }}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-white font-bold text-lg">
                                {getInitials(performer.name || 'Guest')}
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0 flex flex-col h-full">
                            <h3 className="font-heading font-semibold text-gray-900 text-xl mb-2 tracking-tight">
                              {performer.name}
                              {performer.isHeadliner && (
                                <span className="ml-3 inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-800 px-3 py-1 rounded-full shadow-sm">
                                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M10 2l2.39 4.84 5.34.78-3.86 3.76.91 5.32L10 14.77l-4.78 2.53.91-5.32L2.27 7.62l5.34-.78L10 2z" />
                                  </svg>
                                  Headliner
                                </span>
                              )}
                            </h3>
                            {performer.stageName && (
                              <p className="text-sm text-gray-600 font-medium mb-1">Stage Name: <span className="font-semibold text-gray-800">{performer.stageName}</span></p>
                            )}
                            {performer.role && (
                              <p className="text-sm text-gray-600 font-medium mb-1">Role: <span className="font-semibold text-gray-800">{performer.role}</span></p>
                            )}
                            {performer.bio && (
                              <p className="text-sm text-gray-700 leading-relaxed mt-2" style={{
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden'
                              }}>{performer.bio}</p>
                            )}
                            {/* Social Links - only show icons when URL is non-null and non-empty */}
                            {(performer.websiteUrl?.trim() || performer.facebookUrl?.trim() || performer.instagramUrl?.trim() || performer.twitterUrl?.trim() || performer.linkedinUrl?.trim() || performer.youtubeUrl?.trim() || performer.tiktokUrl?.trim()) && (
                              <div className="flex gap-2 pt-4 mt-auto border-t border-white/50">
                                {performer.websiteUrl?.trim() && (
                                  <a
                                    href={performer.websiteUrl!.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-shrink-0 w-9 h-9 rounded-lg bg-white/70 text-teal-700 flex items-center justify-center transition-all duration-200 hover:bg-white"
                                    title="Website"
                                  >
                                    <svg className="w-5 h-5 text-teal-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9-9a9 9 0 00-9-9m0 18a9 9 0 009-9M12 3a9 9 0 00-9 9" />
                                    </svg>
                                  </a>
                                )}
                                {performer.facebookUrl?.trim() && (
                                  <a
                                    href={performer.facebookUrl.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-shrink-0 w-9 h-9 rounded-lg bg-white/70 text-blue-700 flex items-center justify-center transition-all duration-200 hover:bg-white"
                                    title="Facebook"
                                  >
                                    <svg className="w-5 h-5 text-blue-700" fill="currentColor" viewBox="0 0 24 24">
                                      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                                    </svg>
                                  </a>
                                )}
                                {performer.instagramUrl?.trim() && (
                                  <a
                                    href={performer.instagramUrl.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-shrink-0 w-9 h-9 rounded-lg bg-white/70 text-pink-600 flex items-center justify-center transition-all duration-200 hover:bg-white"
                                    title="Instagram"
                                  >
                                    <svg className="w-5 h-5 text-pink-700" fill="currentColor" viewBox="0 0 24 24">
                                      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                                    </svg>
                                  </a>
                                )}
                                {performer.youtubeUrl?.trim() && (
                                  <a
                                    href={performer.youtubeUrl.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-shrink-0 w-9 h-9 rounded-lg bg-white/70 text-red-600 flex items-center justify-center transition-all duration-200 hover:bg-white"
                                    title="YouTube"
                                  >
                                    <svg className="w-5 h-5 text-red-700" fill="currentColor" viewBox="0 0 24 24">
                                      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                                    </svg>
                                  </a>
                                )}
                                {performer.twitterUrl?.trim() && (
                                  <a
                                    href={performer.twitterUrl.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-shrink-0 w-9 h-9 rounded-lg bg-white/70 text-sky-600 flex items-center justify-center transition-all duration-200 hover:bg-white"
                                    title="X (Twitter)"
                                  >
                                    <svg className="w-5 h-5 text-sky-700" fill="currentColor" viewBox="0 0 24 24">
                                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                                    </svg>
                                  </a>
                                )}
                                {performer.linkedinUrl?.trim() && (
                                  <a
                                    href={performer.linkedinUrl.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-shrink-0 w-9 h-9 rounded-lg bg-white/70 text-blue-700 flex items-center justify-center transition-all duration-200 hover:bg-white"
                                    title="LinkedIn"
                                  >
                                    <svg className="w-5 h-5 text-blue-700" fill="currentColor" viewBox="0 0 24 24">
                                      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.047-1.852-3.047-1.853 0-2.136 1.445-2.136 2.939v5.677H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                                    </svg>
                                  </a>
                                )}
                                {performer.tiktokUrl?.trim() && (
                                  <a
                                    href={performer.tiktokUrl.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-shrink-0 w-9 h-9 rounded-lg bg-white/70 text-gray-800 flex items-center justify-center transition-all duration-200 hover:bg-white"
                                    title="TikTok"
                                  >
                                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                                    </svg>
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Agenda Flyer — one event-level schedule image */}
              {agendaFlyer && agendaFlyerUrl && (
                <div className="mb-10">
                  <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-3">
                    <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-sky-100 flex items-center justify-center">
                      <svg className="w-8 h-8 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                    Agenda Flyer
                  </h2>
                  <div className="group relative overflow-hidden rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50 to-white shadow-lg hover:shadow-xl transition-all duration-300 flex flex-col sm:flex-row sm:items-center gap-4 p-4">
                    <div className="relative flex-shrink-0 w-full sm:w-40 h-40 rounded-xl overflow-hidden bg-white border border-sky-100">
                      <Image
                        src={agendaFlyerUrl}
                        alt={agendaFlyer.title || 'Agenda Flyer'}
                        fill
                        className="object-contain"
                        sizes="160px"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-heading text-lg font-semibold text-gray-900">
                        {agendaFlyer.title || 'Agenda Flyer'}
                      </h3>
                      <p className="text-sm text-gray-700 mt-1">
                        View or download the full-day event schedule.
                      </p>
                      <div className="mt-4 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => setShowAgendaFlyerSlideshow(true)}
                          className="flex-shrink-0 h-14 rounded-xl bg-sky-100 hover:bg-sky-200 flex items-center justify-center gap-3 transition-all duration-300 hover:scale-105 px-6"
                          title="View Agenda Flyer"
                          aria-label="View Agenda Flyer"
                        >
                          <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-sky-200 flex items-center justify-center">
                            <svg className="w-6 h-6 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                          </div>
                          <span className="font-semibold text-sky-700">View</span>
                        </button>
                        <a
                          href={agendaFlyerUrl}
                          download={agendaFlyer.title || 'agenda-flyer'}
                          className="flex-shrink-0 h-14 rounded-xl bg-teal-100 hover:bg-teal-200 flex items-center justify-center gap-3 transition-all duration-300 hover:scale-105 px-6"
                          title="Download Agenda Flyer"
                          aria-label="Download Agenda Flyer"
                        >
                          <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-teal-200 flex items-center justify-center">
                            <svg className="w-6 h-6 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                          </div>
                          <span className="font-semibold text-teal-700">Download</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Program Directors Section */}
              {programDirectors.length > 0 && (
                <div className="mb-6">
                  <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-3">
                    <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-indigo-100 flex items-center justify-center">
                      <svg className="w-8 h-8 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                    </div>
                    Program Directors
                  </h2>
                  <div className="flex flex-col gap-3">
                    {programDirectors.map((director, index) => {
                      const gradientBackground = cardBackgrounds[getColorIndex(director.id || director.name || index, cardBackgrounds.length)];
                      const avatarGradient = avatarGradients[getColorIndex(director.id || director.name || index, avatarGradients.length)];
                      return (
                      <div
                        key={director.id}
                        className={`${gradientBackground} group relative overflow-hidden rounded-2xl border border-white/50 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1 flex flex-col w-full h-full`}
                        style={{ minHeight: '200px' }}
                      >
                        <div className="absolute inset-0 pointer-events-none opacity-0 transition-opacity duration-300 bg-white/25 group-hover:opacity-100" />
                        <div className="relative z-10 p-4 flex flex-col h-full">
                          <div className="flex items-start gap-4 flex-1">
                            <div className={`relative w-20 h-20 flex-shrink-0 rounded-full overflow-hidden ring-4 ring-white/70 shadow-xl bg-gradient-to-br ${avatarGradient.from} ${avatarGradient.to}`}>
                              {director.photoUrl && !failedImages.has(`director-${director.id}`) ? (
                                <Image
                                  src={director.photoUrl}
                                  alt={director.name}
                                  fill
                                  className="object-cover"
                                  onError={() => {
                                    // Mark this image as failed
                                    setFailedImages(prev => new Set(prev).add(`director-${director.id}`));
                                  }}
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-white font-bold text-lg">
                                  {getInitials(director.name || 'Director')}
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0 flex flex-col h-full">
                              <h3 className="font-heading text-xl font-semibold text-gray-900 mb-2">
                                {director.name}
                              </h3>
                              {director.bio ? (
                                <div className="flex-1 flex flex-col min-h-0">
                                  <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap flex-1">
                                    {director.bio}
                                  </p>
                                </div>
                              ) : (
                                <div className="flex-1"></div>
                              )}
                              <div className="flex flex-wrap gap-2 mt-auto pt-3 border-t border-white/50 text-xs uppercase tracking-wide text-gray-600">
                                <span className="inline-flex items-center gap-1 bg-white/70 text-gray-700 px-3 py-1 rounded-full">
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
                                  </svg>
                                  Program Director
                                </span>
                                {director.role && (
                                  <span className="inline-flex items-center gap-1 bg-white/70 text-gray-700 px-3 py-1 rounded-full">
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4.5v15m-7.5-7.5h15" />
                                    </svg>
                                    {director.role}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-4 mb-6">
                {/* Calendar Link - Only for upcoming events */}
                {isUpcoming && calendarLink && (
                  <a
                    href={calendarLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(mdIconBtn.calendar, 'h-11 px-5')}
                    title="Add to Calendar"
                    aria-label="Add to Calendar"
                  >
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span className="share-btn-label">Add to Calendar</span>
                  </a>
                )}

                {/* Buy Tickets / Fundraiser Image - Same link (givebutter-checkout) for fundraiser events */}
                {(() => {
                  if (!event.startDate) return null;

                  // Get today's date in YYYY-MM-DD format using local timezone
                  const today = new Date();
                  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

                  // Compare dates as strings to avoid timezone parsing issues
                  const eventDateStr = event.startDate ? event.startDate.split('T')[0] : null;

                  if (!eventDateStr) return null;

                  // Check if event date is today or in the future
                  const isToday = eventDateStr === todayStr;
                  const isFuture = eventDateStr > todayStr;
                  const isUpcomingLocal = isToday || isFuture;

                  const buyTicketsTarget = isUpcomingLocal ? resolveBuyTicketsTarget(event, { internalPath: 'tickets' }) : null;
                  const showDonationButton = isDonationBasedEvent(event) && isUpcomingLocal && !isTicketedFundraiserEvent(event);

                  if (!buyTicketsTarget && !showDonationButton) return null;

                  return (
                    <div className="flex flex-col gap-2">
                      {buyTicketsTarget && (() => {
                        const useFundraiserImage =
                          isTicketedFundraiserEvent(event) &&
                          buyTicketsTarget.kind === 'internal' &&
                          buyTicketsTarget.href.includes('givebutter');
                        return (
                        <Link
                          href={buyTicketsTarget.href}
                          className="transition-transform hover:scale-105"
                          title="Buy Tickets"
                          aria-label="Buy Tickets"
                          {...(buyTicketsTarget.kind === 'external'
                            ? { target: '_blank', rel: 'noopener noreferrer' }
                            : {})}
                        >
                          <img
                            alt="Buy Tickets"
                            className="object-contain w-[150px] h-[52px] sm:w-[200px] sm:h-[70px]"
                            src={
                              useFundraiserImage
                                ? '/images/buy_tickets_click_here_fundraiser.png'
                                : '/images/buy_tickets_click_here_red.webp'
                            }
                          />
                        </Link>
                        );
                      })()}
                      {showDonationButton && (
                        <Link
                          href={`/events/${event.id}/donation`}
                          className="flex-shrink-0 h-14 rounded-xl bg-teal-100 hover:bg-teal-200 flex items-center justify-center gap-3 transition-all duration-300 hover:scale-105 px-6"
                          title="Make a Donation"
                          aria-label="Make a Donation"
                        >
                          <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-teal-200 flex items-center justify-center">
                            <svg className="w-6 h-6 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </div>
                          <span className="font-semibold text-teal-700">Make a Donation</span>
                        </Link>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* Sponsors Section - Matching homepage style */}
        {sponsors.length > 0 && (() => {
          // Sort sponsors by priority ranking (lower value = higher priority)
          // If priorityRanking is not set, treat it as lowest priority (sort to end)
          const sortedSponsors = [...sponsors].sort((a, b) => {
            const aPriority = a.sponsor?.priorityRanking ?? 999999;
            const bPriority = b.sponsor?.priorityRanking ?? 999999;
            return aPriority - bPriority; // Ascending order (lower = higher priority)
          });

          // Limit to maximum 12 sponsors
          const displayedSponsors = sortedSponsors.slice(0, 12);
          const hasMoreSponsors = sortedSponsors.length > 12;

          return (
            <div className="mb-8 mt-8">
              <div className={`${getRandomBackground(event.id!)} rounded-2xl shadow-2xl hover:shadow-3xl transition-all duration-300 overflow-hidden`}>
                <div className="p-6">
                  <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-3">
                    <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center">
                      <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                      </svg>
                    </div>
                    Our Sponsors
                  </h2>

                  {/* Sponsors List - Single column layout matching homepage */}
                  <div className="space-y-8 mb-8">
                    {displayedSponsors.map((sponsorJoin, index) => {
                      const sponsor = sponsorJoin.sponsor;
                      if (!sponsor) return null;
                      return (
                        <SponsorCard
                          key={sponsorJoin.id ?? `${sponsor.name ?? 'sponsor'}-${index}`}
                          sponsor={{
                            ...sponsor,
                            bannerImageUrl:
                              (sponsor.id && sponsorBannerImages.get(sponsor.id)) ||
                              sponsor.bannerImageUrl,
                          }}
                          backgroundClass={getSponsorBackground(index)}
                          onCardClick={() => {
                            if (sponsor.id != null) window.location.assign(`/sponsors/${sponsor.id}`);
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* See All Sponsors Button - Only show if there are more than 12 */}
                  {hasMoreSponsors && (
                    <div className="text-center">
                      <Link
                        href={`/events/${event.id}#sponsors`}
                        className="inline-flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-lg font-medium transition-all duration-300 hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                      >
                        <span>See All Sponsors</span>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                        </svg>
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
        {/* Gallery Section - Styled like gallery page */}
        {gallery.length > 0 && (
          <div className="mb-12 mt-12">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-gray-900 via-purple-900 to-indigo-900 border border-white/10 shadow-2xl">
              <div className="absolute inset-0 pointer-events-none opacity-70" style={{ backgroundImage: 'radial-gradient(circle at top left, rgba(255,255,255,0.18), transparent 55%)' }} />
              <div className="relative px-6 py-10 sm:px-10 lg:px-14">
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 text-white mb-10">
                  <div>
                    <div className="flex items-center gap-3 mb-3">
                      <Camera className="w-8 h-8 text-purple-200" />
                      <h2 className="text-3xl md:text-4xl font-heading font-semibold tracking-tight">Event Gallery</h2>
                    </div>
                    <p className="text-lg text-purple-100 max-w-2xl">
                      {gallery.length} {gallery.length === 1 ? 'moment captured from this celebration.' : 'moments captured from this celebration.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    {eventFocusGroupOptions.length > 0 && (
                      <div className="flex items-center gap-2">
                        <label htmlFor="gallery-focus-group" className="text-sm font-medium text-purple-100 whitespace-nowrap">
                          Focus group
                        </label>
                        <select
                          id="gallery-focus-group"
                          value={eventFocusGroupIdFilter ?? ''}
                          onChange={(e) => setEventFocusGroupIdFilter(e.target.value === '' ? null : Number(e.target.value))}
                          className="px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white focus:outline-none focus:ring-2 focus:ring-purple-400 text-sm"
                        >
                          <option value="">All focus groups</option>
                          {eventFocusGroupOptions.map((opt) => (
                            <option key={opt.id} value={opt.id} className="text-gray-900">{opt.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <button
                      onClick={() => {
                        setSlideshowInitialIndex(0);
                        setShowSlideshow(true);
                      }}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 text-white font-semibold shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-0.5"
                    >
                      <Eye className="w-5 h-5" />
                      View Full Gallery
                    </button>
                  </div>
                </div>

                {/* Preview thumbnails grid - Centered like TeamSection */}
                {previewMedia.length > 0 && (
                  <div className="bg-white/10 backdrop-blur-sm rounded-2xl border border-white/20 p-6 shadow-inner">
                    <div className={styles.galleryThumbnailsGrid}>
                          {previewMedia.map((mediaItem) => (
                        <button
                          key={mediaItem.id}
                          onClick={() => {
                            const galleryIndex = gallery.findIndex(m => m.id === mediaItem.id);
                            if (galleryIndex !== -1) {
                              setSlideshowInitialIndex(galleryIndex);
                              setShowSlideshow(true);
                            }
                          }}
                          className={`${styles.galleryThumbnail} relative overflow-hidden cursor-pointer group`}
                        >
                          {(mediaItem.fileUrl || mediaItem.preSignedUrl) ? (
                            <Image
                              src={mediaItem.fileUrl || mediaItem.preSignedUrl || ''}
                              alt={mediaItem.altText || mediaItem.title}
                              fill
                              className="object-cover transition-transform duration-500 group-hover:scale-110"
                                  sizes="(min-width: 1024px) 220px, (min-width: 640px) 200px, 160px"
                            />
                          ) : (
                            <div className="flex items-center justify-center h-full text-white/60">
                              {getMediaTypeIcon(mediaItem.eventMediaType)}
                            </div>
                          )}
                          {(() => {
                            const fgId = (mediaItem as { event_focus_group_id?: number | null }).event_focus_group_id ?? mediaItem.eventFocusGroupId;
                            return fgId != null && focusGroupNameByAssociationId[fgId] ? (
                              <span className="absolute bottom-2 left-2 right-2 text-xs font-medium text-white bg-black/50 rounded px-2 py-1 truncate">
                                {focusGroupNameByAssociationId[fgId]}
                              </span>
                            ) : null;
                          })()}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                        </button>
                      ))}

                      {/* Show remaining count */}
                      {remainingCount > 0 && (
                        <button
                          onClick={() => {
                            setSlideshowInitialIndex(previewMedia.length);
                            setShowSlideshow(true);
                          }}
                          className={`${styles.galleryThumbnail} flex items-center justify-center bg-white/20 text-white text-sm font-semibold rounded-xl backdrop-blur-sm hover:bg-white/30 transition-colors`}
                        >
                          +{remainingCount} more
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Slideshow Modal - Using gallery page component */}
        {showSlideshow && event && (
          <EventMediaSlideshow
            event={event}
            media={gallery}
            onClose={() => setShowSlideshow(false)}
            initialIndex={slideshowInitialIndex}
          />
        )}
        {showAgendaFlyerSlideshow && event && agendaFlyer && (
          <EventMediaSlideshow
            event={event}
            media={[agendaFlyer]}
            onClose={() => setShowAgendaFlyerSlideshow(false)}
            initialIndex={0}
          />
        )}
        <div className="mt-10 text-center">
          <Link
            href="/events"
            className={cn(pitchButton.primaryOnLight, 'inline-flex items-center gap-2')}
            title="View All Events"
            aria-label="View All Events"
          >
            View All Events
          </Link>
        </div>
      </div>
    </main>
  );
}
