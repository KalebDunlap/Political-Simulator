import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-slate-50">
      <Card className="w-full max-w-md mx-4 border-slate-200 shadow-xl">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-serif font-bold text-slate-900">404 Page Not Found</h1>
          </div>
          <p className="mt-4 text-sm text-slate-600 mb-6">
            The page you are looking for does not exist. It may have been dissolved by executive order.
          </p>
          <Link href="/">
            <Button className="w-full bg-primary hover:bg-primary/90 text-white">
              Return to Safety
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
