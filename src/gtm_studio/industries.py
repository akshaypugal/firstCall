"""SMARTe's fixed list of industry names, and matching of everyday names onto it.

Discover refuses a whole search when one ``companyFilters.industry`` value is not on its list.
The names were read from Discover stats (``aggregateBy: ["industry"]``) on 2026-12-16.
"""
from __future__ import annotations

import re

INDUSTRIES = (
    "Accounting Services", "Admin and Business Support Services", "Advertising Services",
    "Aerospace and Aircraft Manufacturing", "Air Transportation", "Animation and Postproduction Services",
    "Apparel and Fashion - Retail Trade", "Armed Forces", "Arts, Entertainment and Recreation",
    "Automobile / Vehicle / Original Equipment Manufacturing", "Banking", "Biotechnology", "Book Publisher",
    "Broadcasting (except Internet)", "Business Services", "Business Support Services",
    "Cable and Other Subscription Programming", "Chemical Manufacturing", "Civic and Social Organization",
    "Civil Engineering", "Collection Agencies", "Computer Related Products", "Construction", "Consumer Services",
    "Defense and Space", "Educational Services", "Electrical and Electronics Manufacturing",
    "Environmental Services", "Events Services", "Executive Offices", "Facilities Services",
    "Farming and Crop Production", "Farming, Ranching and Forestry", "Finance and Insurance Services", "Fisheries",
    "Fitness and Recreational Facilities", "Food and Beverage Manufacturing", "Forestry and Logging", "Fundraising",
    "Government Administration Services", "Healthcare Providers and Medical Practice", "Holding Companies",
    "Horticulture", "Hospital and Health Care", "Hospitality Services", "Household Services", "IT Services",
    "Individual, Family, and Social Services", "Industrial Machinery Manufacturing",
    "Industrial Repair and Maintenance", "Industry Associations", "Insurance and Risk Management",
    "Janitorial Services", "Landscaping Services", "Laundry Services", "Legal Services",
    "Leisure, Travel and Tourism", "Manufacturing", "Media Production", "Medical Devices", "Mining",
    "Mining, Quarrying, and Oil and Gas", "Motion Picture and Sound Recording Industries",
    "Movies and Sound Recording Services", "Newspaper Publishers", "Non-profit Organization Management",
    "Oil and Gas", "Other", "Periodical Publishers", "Personal Care Services", "Pharmaceuticals Manufacturing",
    "Philanthropic Fundraising Services", "Political Organizations", "Primary, Secondary and Higher Education",
    "Professional Organizations", "Publishing Industries", "Radio and Television Broadcasting", "Ranching",
    "Real Estate Services", "Real Estate and Rental and Leasing", "Religious Institutions",
    "Renewables and Environment", "Rental and Leasing Services", "Repair and Maintenance", "Research Services",
    "Restaurants, Bars, and Food Services", "Retail Trade", "Security and Investigations", "Semiconductor Products",
    "Software Development", "Staffing and Recruiting", "Tech, Information and Internet Services",
    "Technology, Telecom, Information and Media Services", "Telecommunications",
    "Transportation, Logistics and Warehousing", "Trucking / Railroad", "Utilities",
    "Vehicle Repair and Maintenance", "Wholesale Trade", "Writing and Editing",
)

_HEALTH = ("Hospital and Health Care", "Healthcare Providers and Medical Practice")
_FINANCE = ("Finance and Insurance Services", "Banking")
_ALIASES = {
    "financial services": _FINANCE, "finance": _FINANCE, "financial": _FINANCE,
    "insurance": ("Insurance and Risk Management",),
    "software": ("Software Development",), "computer software": ("Software Development",), "saas": ("Software Development",),
    "information technology": ("IT Services", "Software Development"),
    "information technology and services": ("IT Services",), "it": ("IT Services",),
    "technology": ("Software Development", "IT Services", "Tech, Information and Internet Services"),
    "internet": ("Tech, Information and Internet Services",),
    "healthcare": _HEALTH, "health care": _HEALTH, "hospitals": ("Hospital and Health Care",),
    "pharmaceuticals": ("Pharmaceuticals Manufacturing",), "pharma": ("Pharmaceuticals Manufacturing",),
    "biotech": ("Biotechnology",), "retail": ("Retail Trade",), "wholesale": ("Wholesale Trade",),
    "education": ("Primary, Secondary and Higher Education", "Educational Services"),
    "higher education": ("Primary, Secondary and Higher Education",),
    "real estate": ("Real Estate Services", "Real Estate and Rental and Leasing"),
    "logistics": ("Transportation, Logistics and Warehousing",),
    "transportation": ("Transportation, Logistics and Warehousing",),
    "automotive": ("Automobile / Vehicle / Original Equipment Manufacturing",),
    "telecom": ("Telecommunications",), "semiconductors": ("Semiconductor Products",),
    "aerospace": ("Aerospace and Aircraft Manufacturing",), "defense": ("Defense and Space",),
    "government": ("Government Administration Services",), "hospitality": ("Hospitality Services",),
    "energy": ("Oil and Gas", "Utilities", "Renewables and Environment"), "oil & gas": ("Oil and Gas",),
    "renewable energy": ("Renewables and Environment",), "chemicals": ("Chemical Manufacturing",),
    "food and beverage": ("Food and Beverage Manufacturing",), "restaurants": ("Restaurants, Bars, and Food Services",),
    "marketing and advertising": ("Advertising Services",), "advertising": ("Advertising Services",),
    "legal": ("Legal Services",), "accounting": ("Accounting Services",), "recruiting": ("Staffing and Recruiting",),
    "non-profit": ("Non-profit Organization Management",), "nonprofit": ("Non-profit Organization Management",),
}


def _key(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", name.lower().replace("&", " and ")).strip()


_LOOKUP = {_key(alias): names for alias, names in _ALIASES.items()} | {_key(name): (name,) for name in INDUSTRIES}


def match_industries(values: list[str]) -> tuple[list[str], list[str]]:
    """Returns (SMARTe industry names, values with no match)."""
    matched: list[str] = []
    unknown: list[str] = []
    for value in values:
        names = _LOOKUP.get(_key(value))
        if names:
            matched.extend(name for name in names if name not in matched)
        else:
            unknown.append(value)
    return matched, unknown
