"use client"

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export default function SupplierPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Supplier Profile</h1>
        <p className="text-muted-foreground">
          Complete your supplier profile so buyers can find and contact you.
        </p>
      </div>

      <Card className="w-full md:w-[560px]">
        <CardHeader>
          <CardTitle>Company Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Categories</Label>
            <Select defaultValue="2">
              <SelectTrigger>
                <SelectValue placeholder="Select categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Food & Beverages</SelectItem>
                <SelectItem value="2">Textiles</SelectItem>
                <SelectItem value="3">Electronics</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Proforma invoice prefix</Label>
            <Select defaultValue="PI">
              <SelectTrigger>
                <SelectValue placeholder="PI" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PI">PI</SelectItem>
                <SelectItem value="PF">PF</SelectItem>
                <SelectItem value="PFI">PFI</SelectItem>
                <SelectItem value="QT">QT</SelectItem>
                <SelectItem value="QUO">QUO</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Delivery offered</Label>
            <Select defaultValue="no">
              <SelectTrigger>
                <SelectValue placeholder="No" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">Yes</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Free delivery above (ETB)</Label>
            <Input type="number" placeholder="0" />
          </div>

          <div className="space-y-2">
            <Label>Delivery fee (ETB)</Label>
            <Input type="number" placeholder="0" />
          </div>

          <div className="space-y-2">
            <Label>Payment term</Label>
            <Select defaultValue="BEFORE_DELIVERY">
              <SelectTrigger>
                <SelectValue placeholder="Before delivery" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BEFORE_DELIVERY">Before delivery</SelectItem>
                <SelectItem value="AFTER_DELIVERY">After delivery</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button className="w-full">Save profile</Button>
        </CardContent>
      </Card>
    </div>
  )
}
