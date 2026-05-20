"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Trash2, Edit2, ChevronDown, Plus, Loader2, ArrowRight, X,
  Package, Snowflake, Thermometer, Mail, Container, Briefcase,
  LayoutGrid, Car, Layers, Users, Percent, Tag, Check, AlertCircle,
} from "lucide-react";
import DashboardBanner from "@/components/ui/DashboardBanner";
import imgDesk from "@/app/assets/ab576223d2665babdbfbcf0c2c488ca622b1efd4.png";
import { useAuth } from "@/lib/auth-context";

type BuiltInCategory = "DRY_BOX"|"FROZEN_BOX"|"COOLER_BOX"|"ENVELOPE"|"CONTAINER"|"LUGGAGE"|"PALLET"|"VEHICLE"|"BUNDLE"|"PASSENGER"|"CUSTOM";
type ContainerType = "DRY"|"FROZEN"|"COOLER";

interface CustomCategory { id: string; name: string; icon?: string|null; }
interface Price { id: string; category: BuiltInCategory; size: string; type: ContainerType|null; value: number; from: {code:string;name:string}; to: {code:string;name:string}; customCategory?: {id:string;name:string}|null; }
interface Location { id: string; code: string; name: string; }

const BUILT_IN = [
  {id:"DRY_BOX",label:"DRY BOX",icon:Package},{id:"FROZEN_BOX",label:"FROZEN BOX",icon:Snowflake},
  {id:"COOLER_BOX",label:"COOLER BOX",icon:Thermometer},{id:"ENVELOPE",label:"ENVELOPE",icon:Mail},
  {id:"CONTAINER",label:"CONTAINER",icon:Container},{id:"LUGGAGE",label:"LUGGAGE",icon:Briefcase},
  {id:"PALLET",label:"PALLET",icon:LayoutGrid},{id:"VEHICLE",label:"VEHICLE",icon:Car},
  {id:"BUNDLE",label:"BUNDLE",icon:Layers},{id:"PASSENGER",label:"PASSENGER",icon:Users},
] as const;

function Toast({message,type,onClose}:{message:string;type:"success"|"error";onClose:()=>void}) {
  useEffect(()=>{const t=setTimeout(onClose,3500);return()=>clearTimeout(t);},[onClose]);
  return (
    <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3 rounded-xl shadow-xl text-white text-[15px] font-semibold ${type==="success"?"bg-[#296341]":"bg-red-600"}`}>
      {type==="success"?<Check className="w-5 h-5"/>:<AlertCircle className="w-5 h-5"/>}
      {message}
      <button onClick={onClose}><X className="w-4 h-4 opacity-70 hover:opacity-100"/></button>
    </div>
  );
}

function VatEditor({apiFetch,isAdmin}:{apiFetch:any;isAdmin:boolean}) {
  const [vat,setVat]=useState<number|null>(null);
  const [editVat,setEditVat]=useState("");
  const [isEditing,setIsEditing]=useState(false);
  const [isSaving,setIsSaving]=useState(false);
  const [toast,setToast]=useState<{message:string;type:"success"|"error"}|null>(null);

  useEffect(()=>{
    apiFetch("/api/vat").then((r:Response)=>r.json()).then((d:any)=>{setVat(d.vat);setEditVat(String(d.vat));}).catch(()=>{setVat(12);setEditVat("12");});
  },[apiFetch]);

  const handleSave=async()=>{
    const p=parseFloat(editVat);
    if(isNaN(p)||p<0||p>100){setToast({message:"VAT must be 0–100",type:"error"});return;}
    setIsSaving(true);
    try{
      const res=await apiFetch("/api/vat",{method:"PATCH",body:JSON.stringify({vat:p})});
      const d=await res.json();
      if(!res.ok)throw new Error(d.error);
      setVat(p);setIsEditing(false);setToast({message:`Global VAT updated to ${p}%`,type:"success"});
    }catch(e:any){setToast({message:e.message||"Failed",type:"error"});}
    finally{setIsSaving(false);}
  };

  return(
    <>
      {toast&&<Toast message={toast.message} type={toast.type} onClose={()=>setToast(null)}/>}
      <div className="bg-[#132540] rounded-2xl p-6 lg:p-8 mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center flex-shrink-0">
            <Percent className="w-6 h-6 text-white"/>
          </div>
          <div>
            <p className="text-white/60 text-[13px] font-semibold uppercase tracking-widest">Global VAT Rate</p>
            <p className="text-white text-[13px] mt-0.5">Applied to all bookings site-wide</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {isEditing?(
            <>
              <div className="relative">
                <input type="number" value={editVat} onChange={e=>setEditVat(e.target.value)} min={0} max={100} step={0.1}
                  className="w-28 h-11 bg-white/10 text-white rounded-lg px-4 pr-8 text-[18px] font-bold outline-none focus:ring-2 focus:ring-white/30 border border-white/20"/>
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60 font-bold">%</span>
              </div>
              <button onClick={handleSave} disabled={isSaving}
                className="h-11 px-5 bg-[#296341] hover:bg-[#1e4d31] text-white rounded-lg font-bold text-[14px] transition-colors flex items-center gap-2 disabled:opacity-50">
                {isSaving?<Loader2 className="w-4 h-4 animate-spin"/>:<Check className="w-4 h-4"/>}Save
              </button>
              <button onClick={()=>{setIsEditing(false);setEditVat(String(vat??12));}}
                className="h-11 px-4 bg-white/10 hover:bg-white/20 text-white rounded-lg font-bold text-[14px] transition-colors">Cancel</button>
            </>
          ):(
            <>
              <span className="text-white text-[32px] font-black">{vat!==null?`${vat}%`:"—"}</span>
              {isAdmin&&(
                <button onClick={()=>setIsEditing(true)}
                  className="h-11 px-5 bg-white/10 hover:bg-white/20 text-white rounded-lg font-bold text-[14px] transition-colors flex items-center gap-2">
                  <Edit2 className="w-4 h-4"/>Edit
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function CustomCategoryManager({apiFetch,isAdmin,categories,onCategoriesChange,selectedCustomId,onSelectCustom}:{
  apiFetch:any;isAdmin:boolean;categories:CustomCategory[];onCategoriesChange:(c:CustomCategory[])=>void;selectedCustomId:string|null;onSelectCustom:(id:string)=>void;
}) {
  const [newName,setNewName]=useState("");
  const [isAdding,setIsAdding]=useState(false);
  const [showAddForm,setShowAddForm]=useState(false);
  const [toast,setToast]=useState<{message:string;type:"success"|"error"}|null>(null);

  const handleAdd=async()=>{
    if(!newName.trim())return;
    setIsAdding(true);
    try{
      const res=await apiFetch("/api/custom-categories",{method:"POST",body:JSON.stringify({name:newName.trim()})});
      const d=await res.json();
      if(!res.ok)throw new Error(d.error);
      onCategoriesChange([...categories,d.category]);
      setNewName("");setShowAddForm(false);
      setToast({message:`Category "${d.category.name}" created`,type:"success"});
    }catch(e:any){setToast({message:e.message||"Failed",type:"error"});}
    finally{setIsAdding(false);}
  };

  const handleDelete=async(id:string,name:string)=>{
    if(!confirm(`Delete category "${name}"?`))return;
    try{
      const res=await apiFetch(`/api/custom-categories/${id}`,{method:"DELETE"});
      if(!res.ok)throw new Error("Failed");
      onCategoriesChange(categories.filter(c=>c.id!==id));
      setToast({message:`"${name}" deleted`,type:"success"});
    }catch(e:any){setToast({message:e.message,type:"error"});}
  };

  if(categories.length===0&&!isAdmin)return null;

  return(
    <>
      {toast&&<Toast message={toast.message} type={toast.type} onClose={()=>setToast(null)}/>}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[13px] font-bold text-gray-500 uppercase tracking-widest">Custom Categories</p>
          {isAdmin&&(
            <button onClick={()=>setShowAddForm(!showAddForm)}
              className="flex items-center gap-1.5 text-[13px] font-bold text-[#296341] hover:text-[#1e4d31] transition-colors">
              <Plus className="w-4 h-4"/>Add Category
            </button>
          )}
        </div>
        {showAddForm&&isAdmin&&(
          <div className="flex gap-2 mb-3">
            <input type="text" value={newName} onChange={e=>setNewName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleAdd()}
              placeholder="e.g. Coffin, Wood Ply..." maxLength={50} autoFocus
              className="flex-1 h-10 bg-white border-2 border-[#296341]/30 focus:border-[#296341] rounded-lg px-4 text-[14px] outline-none transition-colors"/>
            <button onClick={handleAdd} disabled={isAdding||!newName.trim()}
              className="h-10 px-4 bg-[#296341] text-white rounded-lg text-[13px] font-bold disabled:opacity-40 flex items-center gap-1.5 hover:bg-[#1e4d31] transition-colors">
              {isAdding?<Loader2 className="w-4 h-4 animate-spin"/>:<Check className="w-4 h-4"/>}Add
            </button>
            <button onClick={()=>{setShowAddForm(false);setNewName("");}}
              className="h-10 px-3 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"><X className="w-4 h-4"/></button>
          </div>
        )}
        {categories.length>0&&(
          <div className="flex flex-wrap gap-2">
            {categories.map(cat=>(
              <div key={cat.id} className="flex items-center gap-1 group">
                <button onClick={()=>onSelectCustom(cat.id)}
                  className={`flex items-center gap-2 py-2 px-4 rounded-[10px] text-[14px] font-semibold border-2 transition-all ${selectedCustomId===cat.id?"bg-[#296341] text-white border-[#296341]":"bg-white text-[#296341] border-gray-200 hover:border-[#296341]/40"}`}>
                  <Tag className="w-4 h-4"/>{cat.name}
                </button>
                {isAdmin&&(
                  <button onClick={()=>handleDelete(cat.id,cat.name)}
                    className="w-6 h-6 flex items-center justify-center rounded-full text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100">
                    <X className="w-3.5 h-3.5"/>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function PriceManagementContent() {
  const {user,apiFetch}=useAuth();
  const isAdmin=user?.role==="ADMIN";

  const [selectedCategory,setSelectedCategory]=useState<BuiltInCategory|null>("DRY_BOX");
  const [selectedCustomId,setSelectedCustomId]=useState<string|null>(null);
  const [customCategories,setCustomCategories]=useState<CustomCategory[]>([]);
  const [prices,setPrices]=useState<Price[]>([]);
  const [locations,setLocations]=useState<Location[]>([]);
  const [isLoading,setIsLoading]=useState(false);
  const [error,setError]=useState("");
  const [pagination,setPagination]=useState({page:1,total:0,totalPages:0});
  const [toast,setToast]=useState<{message:string;type:"success"|"error"}|null>(null);
  const [formSize,setFormSize]=useState("");
  const [formValue,setFormValue]=useState("");
  const [formFrom,setFormFrom]=useState("NAS");
  const [formTo,setFormTo]=useState("GTC");
  const [formType,setFormType]=useState<ContainerType>("DRY");
  const [isSubmitting,setIsSubmitting]=useState(false);
  const [editingId,setEditingId]=useState<string|null>(null);

  const isCustomSelected=selectedCategory===null&&selectedCustomId!==null;
  const needsType=(cat:BuiltInCategory|null)=>cat==="CONTAINER";
  const isPassenger=(cat:BuiltInCategory|null)=>cat==="PASSENGER";
  const currentLabel=selectedCategory
    ?BUILT_IN.find(c=>c.id===selectedCategory)?.label??selectedCategory
    :customCategories.find(c=>c.id===selectedCustomId)?.name??"CUSTOM";

  useEffect(()=>{
    apiFetch("/api/locations").then((r:Response)=>r.json()).then((d:any)=>{
      if(d.locations?.length){setLocations(d.locations);setFormFrom(d.locations[0].code);setFormTo(d.locations[1]?.code??d.locations[0].code);}
    }).catch(console.error);
  },[apiFetch]);

  useEffect(()=>{
    apiFetch("/api/custom-categories").then((r:Response)=>r.json()).then((d:any)=>setCustomCategories(d.categories??[])).catch(console.error);
  },[apiFetch]);

  const fetchPrices=useCallback(async(page:number=1)=>{
    setIsLoading(true);setError("");
    try{
      let url=`/api/prices?limit=5&page=${page}`;
      if(isCustomSelected&&selectedCustomId)url+=`&category=CUSTOM&customCategoryId=${selectedCustomId}`;
      else if(selectedCategory)url+=`&category=${selectedCategory}`;
      const res=await apiFetch(url);
      const d=await res.json();
      if(res.ok){setPrices(d.prices??[]);setPagination(d.pagination??{page:1,total:0,totalPages:0});}
      else{setError(d.error??"Failed");setPrices([]);}
    }catch(e:any){setError(e.message);setPrices([]);}
    finally{setIsLoading(false);}
  },[apiFetch,selectedCategory,selectedCustomId,isCustomSelected]);

  useEffect(()=>{fetchPrices(1);},[selectedCategory,selectedCustomId,fetchPrices]);

  const resetForm=()=>{setEditingId(null);setFormSize("");setFormValue("");};
  const selectBuiltIn=(id:string)=>{setSelectedCategory(id as BuiltInCategory);setSelectedCustomId(null);resetForm();};
  const selectCustom=(id:string)=>{setSelectedCategory(null);setSelectedCustomId(id);resetForm();};

  const handleAdd=async()=>{
    if(!formSize||!formValue){setError("Please fill in size and value");return;}
    setIsSubmitting(true);setError("");
    try{
      const body:any={category:isCustomSelected?"CUSTOM":selectedCategory,size:formSize,value:parseFloat(formValue),fromCode:formFrom,toCode:formTo};
      if(needsType(selectedCategory))body.type=formType;
      if(isCustomSelected)body.customCategoryId=selectedCustomId;
      const res=await apiFetch("/api/prices",{method:"POST",body:JSON.stringify(body)});
      const d=await res.json();
      if(!res.ok){setError(d.error??"Failed");return;}
      setToast({message:"Price added successfully",type:"success"});resetForm();fetchPrices(1);
    }catch(e:any){setError(e.message);}finally{setIsSubmitting(false);}
  };

  const handleEdit=(price:Price)=>{setEditingId(price.id);setFormSize(price.size);setFormValue(price.value.toString());setFormFrom(price.from.code);setFormTo(price.to.code);if(price.type)setFormType(price.type);};

  const handleUpdate=async()=>{
    if(!editingId||!formSize||!formValue)return;
    setIsSubmitting(true);setError("");
    try{
      const body:any={size:formSize,value:parseFloat(formValue),fromCode:formFrom,toCode:formTo};
      if(needsType(selectedCategory))body.type=formType;
      const res=await apiFetch(`/api/prices/${editingId}`,{method:"PATCH",body:JSON.stringify(body)});
      const d=await res.json();
      if(!res.ok){setError(d.error??"Failed");return;}
      setToast({message:"Price updated",type:"success"});resetForm();fetchPrices(pagination.page);
    }catch(e:any){setError(e.message);}finally{setIsSubmitting(false);}
  };

  const handleDelete=async(id:string)=>{
    if(!confirm("Delete this price?"))return;
    try{
      const res=await apiFetch(`/api/prices/${id}`,{method:"DELETE"});
      const d=await res.json();
      if(!res.ok){setError(d.error??"Failed");return;}
      setToast({message:"Price deleted",type:"success"});
      fetchPrices(prices.length===1&&pagination.page>1?pagination.page-1:pagination.page);
    }catch(e:any){setError(e.message);}
  };

  const locationOptions=locations.length>0?locations.map(l=>({value:l.code,label:l.code})):[{value:"NAS",label:"NAS"},{value:"GTC",label:"GTC"},{value:"MHA",label:"MHA"}];

  return(
    <div className="bg-white min-h-screen">
      {toast&&<Toast message={toast.message} type={toast.type} onClose={()=>setToast(null)}/>}
      <DashboardBanner imageSrc={imgDesk.src} alt="Price Management" objectFit="contain" className="mb-8 lg:mb-12 bg-gray-50/50"/>
      <main className="max-w-[1400px] mx-auto px-4 lg:px-8 pb-12">
        <div className="mb-8 lg:mb-10 text-center lg:text-left">
          <h1 className="text-[28px] lg:text-[36px] font-bold text-black mb-1">PRICE MANAGEMENT</h1>
          <div className="h-[4px] bg-black w-[120px] lg:w-[180px] mx-auto lg:mx-0"/>
        </div>

        {/* Global VAT */}
        <VatEditor apiFetch={apiFetch} isAdmin={isAdmin}/>

        {/* Built-in tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 lg:gap-4 mb-6">
          {BUILT_IN.map(cat=>{
            const Icon=cat.icon;
            const isSel=selectedCategory===cat.id;
            return(
              <button key={cat.id} onClick={()=>selectBuiltIn(cat.id)}
                className={`py-3 lg:py-4 px-3 rounded-[12px] text-[14px] lg:text-[16px] font-semibold border-2 transition-all shadow-sm flex flex-col items-center gap-2 ${isSel?"bg-[#296341] text-white border-[#296341]":"bg-white text-[#296341] border-gray-100 hover:border-[#296341]/30 hover:bg-[#296341]/5"}`}>
                <Icon className={`w-6 h-6 lg:w-8 lg:h-8 ${isSel?"text-white":"text-[#296341]"}`}/>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Custom categories */}
        <CustomCategoryManager apiFetch={apiFetch} isAdmin={isAdmin} categories={customCategories}
          onCategoriesChange={setCustomCategories} selectedCustomId={isCustomSelected?selectedCustomId:null} onSelectCustom={selectCustom}/>

        {/* Prices panel */}
        <div className="bg-[#c2dcd1] rounded-2xl p-4 lg:p-10 shadow-lg mb-12 border-b-4 border-[#296341]">
          <div className="bg-[#296341] py-2 lg:py-3 rounded-lg text-center mb-6 lg:mb-10 shadow-md">
            <h2 className="text-[20px] lg:text-[28px] font-bold text-white tracking-widest uppercase">{currentLabel}</h2>
          </div>
          {error&&(
            <div className="bg-red-100 text-red-700 px-4 py-3 rounded-md mb-6 flex items-center justify-between">
              <span>{error}</span><button onClick={()=>setError("")}><X className="w-5 h-5"/></button>
            </div>
          )}
          <div className="space-y-6 lg:space-y-10">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-12">
              <div>
                <label className="block text-[18px] lg:text-[24px] font-bold mb-2 lg:mb-3">{isPassenger(selectedCategory)?"Passenger Type":"Size / Description"}</label>
                {isPassenger(selectedCategory)?(
                  <div className="relative">
                    <select value={formSize} onChange={e=>setFormSize(e.target.value)} className="w-full h-[48px] lg:h-[54px] bg-white rounded-md appearance-none px-4 lg:px-6 text-[16px] lg:text-[20px] shadow-sm outline-none focus:ring-2 focus:ring-[#296341]">
                      <option value="">Select type...</option>
                      {["Infant","Child","Adult"].map(t=><option key={t} value={t}>{t}</option>)}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-[#296341] pointer-events-none w-4 h-4"/>
                  </div>
                ):(
                  <input type="text" value={formSize} onChange={e=>setFormSize(e.target.value)}
                    placeholder={isCustomSelected?"e.g. Standard, Large...":"e.g. Small, Medium, 20 ft"}
                    className="w-full h-[48px] lg:h-[54px] bg-white rounded-md px-4 lg:px-6 text-[16px] lg:text-[20px] shadow-sm outline-none focus:ring-2 focus:ring-[#296341]"/>
                )}
              </div>
              <div>
                <label className="block text-[18px] lg:text-[24px] font-bold mb-2 lg:mb-3">Location</label>
                <div className="flex items-center gap-3 lg:gap-4">
                  <div className="relative flex-1">
                    <select value={formFrom} onChange={e=>setFormFrom(e.target.value)} className="w-full h-[48px] lg:h-[54px] bg-white rounded-md appearance-none px-4 lg:px-6 text-[16px] lg:text-[20px] shadow-sm outline-none focus:ring-2 focus:ring-[#296341]">
                      {locationOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-[#296341] pointer-events-none w-4 h-4"/>
                  </div>
                  <ArrowRight className="w-6 h-6 lg:w-8 lg:h-8 text-gray-700 flex-shrink-0"/>
                  <div className="relative flex-1">
                    <select value={formTo} onChange={e=>setFormTo(e.target.value)} className="w-full h-[48px] lg:h-[54px] bg-white rounded-md appearance-none px-4 lg:px-6 text-[16px] lg:text-[20px] shadow-sm outline-none focus:ring-2 focus:ring-[#296341]">
                      {locationOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-[#296341] pointer-events-none w-4 h-4"/>
                  </div>
                </div>
              </div>
            </div>
            {needsType(selectedCategory)&&(
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-12">
                <div>
                  <label className="block text-[18px] lg:text-[24px] font-bold mb-2 lg:mb-3">Type</label>
                  <div className="relative">
                    <select value={formType} onChange={e=>setFormType(e.target.value as ContainerType)} className="w-full h-[48px] lg:h-[54px] bg-white rounded-md appearance-none px-4 lg:px-6 text-[16px] lg:text-[20px] shadow-sm outline-none focus:ring-2 focus:ring-[#296341]">
                      <option value="DRY">DRY</option><option value="FROZEN">FROZEN</option><option value="COOLER">COOLER</option>
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-[#296341] pointer-events-none w-4 h-4"/>
                  </div>
                </div><div/>
              </div>
            )}
            <div className="flex flex-col lg:flex-row lg:items-end gap-6 lg:gap-12">
              <div className="flex-1">
                <label className="block text-[18px] lg:text-[24px] font-bold mb-2 lg:mb-3">Value ($)</label>
                <input type="number" value={formValue} onChange={e=>setFormValue(e.target.value)} placeholder="0.00"
                  className="w-full h-[48px] lg:h-[54px] bg-white rounded-md px-4 lg:px-6 text-[16px] lg:text-[20px] shadow-sm outline-none focus:ring-2 focus:ring-[#296341]"/>
              </div>
              <div className="flex gap-4">
                {editingId?(
                  <>
                    <button onClick={handleUpdate} disabled={isSubmitting} className="flex-1 lg:flex-none bg-[#132540] text-white px-8 lg:px-12 py-3 lg:py-4 rounded-md text-[18px] lg:text-[24px] font-bold hover:bg-[#1a3254] transition-all shadow-md active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2">
                      {isSubmitting&&<Loader2 className="w-5 h-5 animate-spin"/>}UPDATE
                    </button>
                    <button onClick={resetForm} className="flex-1 lg:flex-none bg-gray-400 text-white px-6 lg:px-8 py-3 lg:py-4 rounded-md text-[18px] lg:text-[24px] font-bold hover:bg-gray-500 transition-all shadow-md active:scale-95">CANCEL</button>
                  </>
                ):(
                  <button onClick={handleAdd} disabled={isSubmitting} className="w-full lg:w-auto bg-[#132540] text-white px-8 lg:px-12 py-3 lg:py-4 rounded-md text-[18px] lg:text-[24px] font-bold hover:bg-[#1a3254] transition-all shadow-md active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2">
                    {isSubmitting&&<Loader2 className="w-5 h-5 animate-spin"/>}ADD
                  </button>
                )}
              </div>
            </div>
            {isLoading&&prices.length===0?(
              <div className="flex justify-center py-12"><Loader2 className="w-12 h-12 animate-spin text-[#296341]"/></div>
            ):prices.length===0?(
              <div className="py-12 lg:py-20 flex flex-col items-center justify-center text-gray-500">
                <div className="w-16 h-16 lg:w-20 lg:h-20 bg-white rounded-full flex items-center justify-center mb-4 shadow-sm">
                  <Plus className="w-8 h-8 lg:w-10 lg:h-10 text-gray-300"/>
                </div>
                <p className="text-[18px] lg:text-[24px] font-medium tracking-wide">No prices found</p>
                <p className="text-[14px] lg:text-[16px] mt-2">Add your first price above</p>
              </div>
            ):(
              <>
                <div className="overflow-x-auto scrollbar-hide -mx-2 px-2">
                  <div className="min-w-[600px] lg:min-w-0 space-y-3 lg:space-y-4">
                    {prices.map(price=>(
                      <div key={price.id} className={`bg-white rounded-md border p-2 flex items-center shadow-sm group ${editingId===price.id?"border-[#296341] border-2":"border-[#296341]/30"}`}>
                        <div className="w-[120px] lg:w-[150px] font-bold text-[16px] lg:text-[22px] px-3 lg:px-4 border-r border-gray-100 flex-shrink-0">{price.size}</div>
                        {needsType(selectedCategory)&&<div className="w-[100px] lg:w-[120px] font-bold text-[16px] lg:text-[22px] px-3 lg:px-4 border-r border-gray-100 flex-shrink-0">{price.type??"—"}</div>}
                        <div className="w-[120px] lg:w-[150px] font-bold text-[16px] lg:text-[22px] px-3 lg:px-4 border-r border-gray-100 flex-shrink-0">${price.value.toFixed(2)}</div>
                        <div className="flex-1 font-bold text-[16px] lg:text-[22px] px-3 lg:px-4 flex items-center gap-3 lg:gap-4 overflow-hidden">
                          <span className="truncate">{price.from.code}</span>
                          <ArrowRight className="w-4 h-4 lg:w-5 lg:h-5 opacity-40 flex-shrink-0"/>
                          <span className="truncate">{price.to.code}</span>
                        </div>
                        <div className="flex gap-1 lg:gap-2 px-2 lg:px-4 flex-shrink-0">
                          <button onClick={()=>handleEdit(price)} className="p-2 hover:bg-gray-100 rounded-md transition-colors"><Edit2 className="w-4 h-4 lg:w-5 lg:h-5 text-gray-600"/></button>
                          <button onClick={()=>handleDelete(price.id)} className="p-2 hover:bg-red-50 rounded-md transition-colors"><Trash2 className="w-4 h-4 lg:w-5 lg:h-5 text-[#296341] group-hover:text-red-500"/></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-6 border-t border-[#296341]/10 mt-6">
                  <div className="flex flex-col items-center sm:items-start">
                    <p className="text-[14px] lg:text-[16px] font-black italic text-[#296341] uppercase tracking-widest">Showing {((pagination.page-1)*5)+1}–{Math.min(pagination.page*5,pagination.total)}</p>
                    <p className="text-[12px] font-bold text-gray-400 uppercase tracking-tighter">Total: {pagination.total} Prices</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={()=>fetchPrices(pagination.page-1)} disabled={pagination.page<=1||isLoading} className="w-10 h-10 lg:w-12 lg:h-12 flex items-center justify-center rounded-[10px] border-2 border-[#296341]/20 disabled:opacity-20 hover:bg-white hover:border-[#296341] transition-all active:scale-90 shadow-sm">
                      <ChevronDown className="w-5 h-5 rotate-90"/>
                    </button>
                    <div className="flex items-center gap-2">
                      {(()=>{
                        const total=pagination.totalPages,current=pagination.page,pages:(number|string)[]=[];
                        if(total<=7){for(let i=1;i<=total;i++)pages.push(i);}
                        else{pages.push(1);if(current>3)pages.push("...");const s=Math.max(2,current-1),e=Math.min(total-1,current+1);for(let i=s;i<=e;i++){if(!pages.includes(i))pages.push(i);}if(current<total-2)pages.push("...");if(!pages.includes(total))pages.push(total);}
                        return pages.map((p,idx)=>(
                          <button key={idx} onClick={()=>typeof p==="number"?fetchPrices(p):null} disabled={typeof p!=="number"||isLoading}
                            className={`w-10 h-10 lg:w-12 lg:h-12 rounded-[10px] font-black text-[14px] lg:text-[18px] transition-all active:scale-95 shadow-sm ${p===pagination.page?"bg-[#296341] text-white shadow-lg shadow-[#296341]/30 -translate-y-1":typeof p!=="number"?"cursor-default text-gray-300":"bg-white border-2 border-white text-[#132540] hover:border-[#296341] hover:text-[#296341]"}`}>
                            {p}
                          </button>
                        ));
                      })()}
                    </div>
                    <button onClick={()=>fetchPrices(pagination.page+1)} disabled={pagination.page>=pagination.totalPages||isLoading} className="w-10 h-10 lg:w-12 lg:h-12 flex items-center justify-center rounded-[10px] border-2 border-[#296341]/20 disabled:opacity-20 hover:bg-white hover:border-[#296341] transition-all active:scale-90 shadow-sm">
                      <ChevronDown className="w-5 h-5 -rotate-90"/>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function PriceManagement() {
  return <PriceManagementContent />;
}