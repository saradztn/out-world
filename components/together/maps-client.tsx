"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ExternalLink, LoaderCircle, MapPin } from "lucide-react";

type Participant = { user_id: string; display_name: string; role: "host" | "guest" };
type SharedLocation = { user_id: string; latitude: number; longitude: number; accuracy_m: number | null; updated_at: string };

export default function MapsClient({ roomCode }: { roomCode: string }) {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [locations, setLocations] = useState<SharedLocation[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const roomCodeValid = /^\d{8}$/.test(roomCode);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/locations`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "تعذر تحميل مواقع الغرفة.");
        if (!active) return;
        setParticipants(data.participants ?? []);
        setLocations(data.locations ?? []);
        setSelectedId((current: string) => current || data.participants?.[0]?.user_id || "");
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "تعذر تحميل الخريطة.");
      } finally {
        if (active) setLoading(false);
      }
    }
    if (!roomCodeValid) return () => { active = false; };
    void load();
    const refresh = window.setInterval(() => void load(), 20_000);
    return () => { active = false; window.clearInterval(refresh); };
  }, [roomCode, roomCodeValid]);

  const selected = participants.find((person) => person.user_id === selectedId);
  const location = useMemo(() => locations.find((item) => item.user_id === selectedId), [locations, selectedId]);
  const mapUrl = location ? `https://maps.google.com/maps?q=${location.latitude},${location.longitude}&z=15&output=embed` : "";
  const googleMapsUrl = location ? `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}` : "";

  return (
    <main className="maps-page" dir="rtl">
      <header className="maps-header"><a href={`/room/${encodeURIComponent(roomCode)}`}><ArrowLeft size={17} /> العودة للغرفة</a><span>Love Asia</span></header>
      <section className="maps-card">
        <span className="maps-icon"><MapPin size={22} /></span>
        <h1>موقع أعضاء الغرفة</h1>
        <p>لا يظهر موقع أحد إلا بعد أن يختار بنفسه مشاركة موقعه من إعدادات الغرفة.</p>
        {!roomCodeValid ? <div className="maps-error" role="alert">افتح الخريطة من داخل غرفة صالحة.</div> : loading ? <div className="maps-loading"><LoaderCircle className="spin" size={19} /> جارٍ تحميل المواقع...</div> : error ? <div className="maps-error" role="alert">{error}</div> : <>
          <label htmlFor="maps-person">اختر الاسم</label>
          <select id="maps-person" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
            {participants.map((person) => <option key={person.user_id} value={person.user_id}>{person.display_name}</option>)}
          </select>
          {location ? <>
            <div className="maps-person-status"><b>{selected?.display_name}</b><span>آخر تحديث: {new Date(location.updated_at).toLocaleString("ar-DZ")}</span>{location.accuracy_m !== null && <span>دقة تقريبية: {Math.round(location.accuracy_m)} متر</span>}</div>
            <iframe className="google-map" title={`موقع ${selected?.display_name ?? "المشارك"}`} src={mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            <a className="maps-open-link" href={googleMapsUrl} target="_blank" rel="noreferrer">فتح في خرائط Google <ExternalLink size={15} /></a>
          </> : <div className="maps-empty"><MapPin size={20} /><b>{selected?.display_name ?? "هذا المشارك"} لم يشارك موقعه</b><span>يجب أن يضغط صاحب الجهاز على «السماح بالموقع» داخل الغرفة ويوافق على إذن المتصفح.</span></div>}
        </>}
      </section>
    </main>
  );
}
